from io import BytesIO
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.access import Actor
from app.core.database import get_db
from app.models.committee import Committee
from app.routers import committees


class FakeSession:
    def __init__(self, committee: Committee):
        self.committee = committee

    async def get(self, model, item_id):
        if model is Committee and item_id == self.committee.id:
            return self.committee
        return None

    async def commit(self):
        return None

    async def refresh(self, instance):
        return None


def image_bytes(image_format: str = "PNG") -> bytes:
    buffer = BytesIO()
    Image.new("RGB", (16, 16), "navy").save(buffer, format=image_format)
    return buffer.getvalue()


def test_admin_can_upload_replace_and_remove_committee_logo(tmp_path, monkeypatch):
    committee = Committee(id=uuid4(), nom="COMEL", description=None, actif=True)
    session = FakeSession(committee)
    actor = Actor(id=uuid4(), role="admin", committee_id=None, permission=None)
    app = FastAPI()
    app.include_router(committees.router)

    async def override_db():
        yield session

    async def no_op_audit(*args, **kwargs):
        return None

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[committees.admin_only] = lambda: actor
    monkeypatch.setattr(committees, "log_action", no_op_audit)
    monkeypatch.setattr(committees, "UPLOAD_DIR", tmp_path)

    with TestClient(app) as client:
        uploaded = client.post(
            f"/committees/{committee.id}/logo",
            files={"file": ("logo.png", image_bytes(), "image/png")},
        )
        assert uploaded.status_code == 200
        first_logo = uploaded.json()["logo_url"]
        first_file = tmp_path / first_logo.rsplit("/", 1)[-1]
        assert first_file.is_file()

        replaced = client.post(
            f"/committees/{committee.id}/logo",
            files={"file": ("logo.webp", image_bytes("WEBP"), "image/webp")},
        )
        assert replaced.status_code == 200
        second_logo = replaced.json()["logo_url"]
        assert second_logo != first_logo
        assert not first_file.exists()

        removed = client.delete(f"/committees/{committee.id}/logo")
        assert removed.status_code == 204
        assert committee.logo_url is None
        assert not (tmp_path / second_logo.rsplit("/", 1)[-1]).exists()


def test_committee_logo_rejects_non_image_files(tmp_path, monkeypatch):
    committee = Committee(id=uuid4(), nom="COMIAI", description=None, actif=True)
    session = FakeSession(committee)
    actor = Actor(id=uuid4(), role="admin", committee_id=None, permission=None)
    app = FastAPI()
    app.include_router(committees.router)

    async def override_db():
        yield session

    async def no_op_audit(*args, **kwargs):
        return None

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[committees.admin_only] = lambda: actor
    monkeypatch.setattr(committees, "log_action", no_op_audit)
    monkeypatch.setattr(committees, "UPLOAD_DIR", tmp_path)

    with TestClient(app) as client:
        response = client.post(
            f"/committees/{committee.id}/logo",
            files={"file": ("logo.png", b"not an image", "image/png")},
        )

    assert response.status_code == 400
    assert committee.logo_url is None
    assert not list(tmp_path.iterdir())
