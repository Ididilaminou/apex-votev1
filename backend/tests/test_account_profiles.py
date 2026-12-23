from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.access import Actor
from app.core.security import hash_password, verify_password
from app.deps import get_current_actor
from app.models.committee import Committee
from app.models.student import Student
from app.models.user import User
from app.routers import account, admin


class FakeSession:
    def __init__(self, *objects):
        self.objects = {type(value): value for value in objects}
        self.commits = 0

    async def get(self, model, item_id):
        value = self.objects.get(model)
        return value if value and value.id == item_id else None

    async def commit(self):
        self.commits += 1

    async def refresh(self, instance):
        return None

    async def rollback(self):
        return None


def test_student_can_update_contact_details_and_password(monkeypatch):
    student = Student(
        id=uuid4(),
        matricule="26IAI001",
        nom="Mekongo",
        prenom="Aline",
        email="aline@iai.cm",
        telephone="699000000",
        password_hash=hash_password("ancien-mot-de-passe"),
        actif=True,
    )
    session = FakeSession(student)
    app = FastAPI()
    app.include_router(account.router)

    async def override_db():
        yield session

    async def no_op_audit(*args, **kwargs):
        return None

    app.dependency_overrides[get_current_actor] = lambda: student
    app.dependency_overrides[account.get_db] = override_db
    monkeypatch.setattr(account, "log_action", no_op_audit)

    with TestClient(app) as client:
        response = client.patch(
            "/account/me",
            json={
                "nom": "Mekongo N.",
                "email": "aline.n@iai.cm",
                "telephone": "699111222",
                "current_password": "ancien-mot-de-passe",
                "new_password": "nouveau-mot-de-passe-securise",
            },
        )

    assert response.status_code == 200
    assert response.json()["nom"] == "Mekongo N."
    assert response.json()["role"] == "etudiant"
    assert response.json()["email"] == "aline.n@iai.cm"
    assert student.telephone == "699111222"
    assert verify_password("nouveau-mot-de-passe-securise", student.password_hash)
    assert session.commits == 1


def test_password_change_requires_the_current_password(monkeypatch):
    student = Student(
        id=uuid4(),
        matricule="26IAI002",
        nom="Ngono",
        prenom="Marc",
        email=None,
        telephone=None,
        password_hash=hash_password("mot-de-passe-courant"),
        actif=True,
    )
    session = FakeSession(student)
    app = FastAPI()
    app.include_router(account.router)

    async def override_db():
        yield session

    app.dependency_overrides[get_current_actor] = lambda: student
    app.dependency_overrides[account.get_db] = override_db

    with TestClient(app) as client:
        response = client.patch(
            "/account/me",
            json={"current_password": "incorrect", "new_password": "un-nouveau-mot-de-passe"},
        )

    assert response.status_code == 400
    assert session.commits == 0


def test_admin_can_edit_staff_identity_and_committee_assignment(monkeypatch):
    committee = Committee(id=uuid4(), nom="COMEL", description=None, actif=True)
    member = User(
        id=uuid4(),
        email="ancien@iai.cm",
        nom="Ancien nom",
        password_hash=hash_password("mot-de-passe-initial"),
        role="comite",
        committee_id=committee.id,
        permission="observateur",
        actif=True,
    )
    actor = Actor(id=uuid4(), role="admin", committee_id=None, permission=None)
    session = FakeSession(member, committee)
    app = FastAPI()
    app.include_router(admin.router)

    async def override_db():
        yield session

    async def no_op_audit(*args, **kwargs):
        return None

    app.dependency_overrides[admin.get_db] = override_db
    app.dependency_overrides[admin.admin_only] = lambda: actor
    monkeypatch.setattr(admin, "log_action", no_op_audit)

    with TestClient(app) as client:
        response = client.patch(
            f"/admin/users/{member.id}",
            json={
                "email": "responsable@iai.cm",
                "nom": "Nouvelle responsable",
                "permission": "responsable",
            },
        )

    assert response.status_code == 200
    assert response.json()["email"] == "responsable@iai.cm"
    assert response.json()["nom"] == "Nouvelle responsable"
    assert response.json()["permission"] == "responsable"
    assert session.commits == 1
