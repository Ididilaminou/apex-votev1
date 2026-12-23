from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import Actor, staff_roles
from app.core.database import get_db
from app.core.security import hash_password
from app.models.committee import Committee
from app.models.election import Election
from app.models.student import Student
from app.models.user import User
from app.services.audit import log_action

router = APIRouter(prefix="/admin", tags=["Administration"])
admin_only = staff_roles("admin")

Permission = Literal[
    "responsable", "secretaire", "gestionnaire_candidatures", "superviseur", "observateur"
]


class StaffCreate(BaseModel):
    email: EmailStr
    nom: str = Field(min_length=2, max_length=150)
    password: str = Field(min_length=10, max_length=128)
    role: Literal["admin", "comite", "auditeur"]
    committee_id: UUID | None = None
    permission: Permission | None = None


class StaffUpdate(BaseModel):
    actif: bool | None = None
    email: EmailStr | None = None
    nom: str | None = Field(default=None, min_length=2, max_length=150)
    role: Literal["admin", "comite", "auditeur"] | None = None
    committee_id: UUID | None = None
    permission: Permission | None = None
    password: str | None = Field(default=None, min_length=10, max_length=128)


class StaffResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    nom: str
    role: str
    committee_id: UUID | None
    permission: str | None
    actif: bool


@router.post("/users", response_model=StaffResponse, status_code=status.HTTP_201_CREATED)
async def create_staff(
    data: StaffCreate, actor: Actor = Depends(admin_only), db: AsyncSession = Depends(get_db)
):
    if data.role == "comite":
        if not data.committee_id or not data.permission:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "Un membre de comité doit avoir un comité et une permission",
            )
        committee = await db.get(Committee, data.committee_id)
        if not committee or not committee.actif:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Comité introuvable ou inactif")
    elif data.committee_id or data.permission:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Comité et permission ne concernent que les membres de comité",
        )

    user = User(
        email=data.email.lower(), nom=data.nom, role=data.role,
        committee_id=data.committee_id, permission=data.permission,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Cet email est déjà utilisé")
    await log_action(db, actor.id, "compte.cree", {
        "user_id": str(user.id), "role": user.role,
        "committee_id": str(user.committee_id) if user.committee_id else None,
        "permission": user.permission,
    })
    await db.commit()
    await db.refresh(user)
    return user


@router.get("/users", response_model=list[StaffResponse])
async def list_staff(actor: Actor = Depends(admin_only), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).order_by(User.role, User.nom))
    return result.scalars().all()


@router.patch("/users/{user_id}", response_model=StaffResponse)
async def update_staff(
    user_id: UUID,
    data: StaffUpdate,
    actor: Actor = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Compte introuvable")
    if user.id == actor.id and data.actif is False:
        raise HTTPException(status.HTTP_409_CONFLICT, "Vous ne pouvez pas désactiver votre propre compte")
    changes = data.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Aucune modification fournie")
    if "email" in changes and changes["email"] is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "L’adresse e-mail ne peut pas être vide")
    if "nom" in changes and changes["nom"] is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le nom ne peut pas être vide")
    if "role" in changes and changes["role"] is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le rôle ne peut pas être vide")
    if user.id == actor.id and "role" in changes:
        raise HTTPException(status.HTTP_409_CONFLICT, "Vous ne pouvez pas modifier votre propre rôle")

    next_role = changes.get("role", user.role)
    next_committee_id = changes.get("committee_id", user.committee_id)
    next_permission = changes.get("permission", user.permission)
    if next_role == "comite":
        if not next_committee_id or not next_permission:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "Un membre de comité doit avoir un comité et une permission",
            )
        if "committee_id" in changes or "role" in changes:
            committee = await db.get(Committee, next_committee_id)
            if not committee or not committee.actif:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "Comité introuvable ou inactif")
    elif changes.get("committee_id") or changes.get("permission"):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Comité et permission sont réservés aux membres de comité",
        )

    if "email" in changes:
        changes["email"] = str(changes["email"]).strip().lower()
    if "nom" in changes:
        changes["nom"] = changes["nom"].strip()
        if len(changes["nom"]) < 2:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le nom doit contenir au moins 2 caractères")
    if changes.get("password"):
        user.password_hash = hash_password(changes.pop("password"))
        changes["password"] = "reinitialise"
    if "role" in changes:
        user.role = next_role
        if next_role != "comite":
            user.committee_id = None
            user.permission = None
    for field in ("actif", "email", "nom", "committee_id", "permission"):
        if field in changes:
            setattr(user, field, changes[field])
    await log_action(db, actor.id, "compte.modifie", {
        "user_id": str(user.id), "champs": sorted(changes.keys()),
    })
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Cet email est déjà utilisé")
    await db.refresh(user)
    return user


@router.get("/dashboard")
async def dashboard(actor: Actor = Depends(admin_only), db: AsyncSession = Depends(get_db)):
    students = await db.scalar(select(func.count()).select_from(Student).where(Student.actif.is_(True)))
    committees = await db.scalar(select(func.count()).select_from(Committee).where(Committee.actif.is_(True)))
    rows = (await db.execute(select(Election.statut, func.count()).group_by(Election.statut))).all()
    return {
        "etudiants_actifs": students,
        "comites_actifs": committees,
        "elections_par_statut": {statut: n for statut, n in rows},
    }