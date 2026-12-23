from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import hash_password, verify_password
from app.deps import get_current_actor
from app.models.student import Student
from app.models.user import User
from app.services.audit import log_action

router = APIRouter(prefix="/account", tags=["Mon compte"])


class AccountProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    role: str
    nom: str
    prenom: str | None = None
    email: str | None = None
    telephone: str | None = None
    matricule: str | None = None
    classe: str | None = None
    filiere: str | None = None
    committee_id: UUID | None = None
    permission: str | None = None


class AccountUpdate(BaseModel):
    nom: str | None = Field(default=None, min_length=2, max_length=150)
    prenom: str | None = Field(default=None, min_length=2, max_length=100)
    email: EmailStr | None = None
    telephone: str | None = Field(default=None, max_length=30)
    current_password: str | None = Field(default=None, max_length=128)
    new_password: str | None = Field(default=None, min_length=10, max_length=128)


def _profile(actor: Student | User) -> AccountProfile:
    if isinstance(actor, Student):
        return AccountProfile(
            id=actor.id,
            role="etudiant",
            nom=actor.nom,
            prenom=actor.prenom,
            email=actor.email,
            telephone=actor.telephone,
            matricule=actor.matricule,
            classe=actor.classe,
            filiere=actor.filiere,
        )
    return AccountProfile(
        id=actor.id,
        role=actor.role,
        nom=actor.nom,
        email=actor.email,
        committee_id=actor.committee_id,
        permission=actor.permission,
    )


@router.get("/me", response_model=AccountProfile)
async def get_account_profile(actor=Depends(get_current_actor)):
    return _profile(actor)


@router.patch("/me", response_model=AccountProfile)
async def update_account_profile(
    data: AccountUpdate,
    actor=Depends(get_current_actor),
    db: AsyncSession = Depends(get_db),
):
    changes = data.model_dump(exclude_unset=True)
    current_password = changes.pop("current_password", None)
    new_password = changes.pop("new_password", None)

    if not changes and new_password is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Aucune modification fournie")

    if isinstance(actor, Student):
        if "nom" in changes and changes["nom"] is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le nom ne peut pas être vide")
        if "prenom" in changes and changes["prenom"] is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le prénom ne peut pas être vide")
        if new_password is not None and len(new_password) < 12:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "Le nouveau mot de passe doit contenir au moins 12 caractères",
            )
    else:
        if "nom" in changes and changes["nom"] is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le nom ne peut pas être vide")
        if "email" in changes and changes["email"] is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "L’adresse e-mail ne peut pas être vide")
        if "prenom" in changes or "telephone" in changes:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "Ces informations ne concernent que les comptes étudiants",
            )
        if "email" in changes:
            changes["email"] = str(changes["email"]).strip().lower()

    if "nom" in changes:
        changes["nom"] = changes["nom"].strip()
        if len(changes["nom"]) < 2:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le nom doit contenir au moins 2 caractères")
    if "prenom" in changes and changes["prenom"] is not None:
        changes["prenom"] = changes["prenom"].strip()
        if len(changes["prenom"]) < 2:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le prénom doit contenir au moins 2 caractères")
    if isinstance(actor, Student) and "email" in changes and changes["email"] is not None:
        changes["email"] = str(changes["email"]).strip().lower()

    if new_password is not None:
        if not current_password or not verify_password(current_password, actor.password_hash):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Le mot de passe actuel est incorrect")
        actor.password_hash = hash_password(new_password)

    for field, value in changes.items():
        setattr(actor, field, value)

    changed_fields = sorted(changes)
    if new_password is not None:
        changed_fields.append("password")
    await log_action(
        db,
        actor.id,
        "compte.profil.modifie",
        {"champs": changed_fields},
    )
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Cette adresse e-mail est déjà utilisée")
    await db.refresh(actor)
    return _profile(actor)
