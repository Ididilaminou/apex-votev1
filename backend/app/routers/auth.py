from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import hash_password, verify_password, create_access_token
from app.deps import get_current_actor
from app.models.student import Student
from app.models.user import User
from app.schemas.auth import StudentLogin, StaffLogin, TokenResponse, ActorResponse


router = APIRouter(prefix="/auth", tags=["Authentification"])


INVALID_CREDENTIALS = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Identifiants incorrects ou compte désactivé.",
    headers={"WWW-Authenticate": "Bearer"},
)


@router.post("/login/student", response_model=TokenResponse)
async def login_student(
    credentials: StudentLogin,
    db: AsyncSession = Depends(get_db),
):
    matricule = credentials.matricule.strip()

    result = await db.execute(
        select(Student).where(
            Student.matricule == matricule,
            Student.actif.is_(True),
        )
    )
    student = result.scalar_one_or_none()

    if student is None or not verify_password(
        credentials.password,
        student.password_hash,
    ):
        raise INVALID_CREDENTIALS

    token = create_access_token(
        subject=str(student.id),
        role="etudiant",
    )

    return TokenResponse(
        access_token=token,
        actor_id=student.id,
        role="etudiant",
        nom=student.nom,
        prenom=student.prenom,
    )


@router.post("/login/staff", response_model=TokenResponse)
async def login_staff(
    credentials: StaffLogin,
    db: AsyncSession = Depends(get_db),
):
    email = credentials.email.strip().lower()

    result = await db.execute(
        select(User).where(
            User.email == email,
            User.actif.is_(True),
        )
    )
    user = result.scalar_one_or_none()

    if user is None or not verify_password(
        credentials.password,
        user.password_hash,
    ):
        raise INVALID_CREDENTIALS

    token = create_access_token(
        subject=str(user.id),
        role=user.role,
    )

    return TokenResponse(
        access_token=token,
        actor_id=user.id,
        role=user.role,
        nom=user.nom,
        committee_id=user.committee_id,
        permission=user.permission,
    )


@router.get("/me", response_model=ActorResponse)
async def get_me(
    actor=Depends(get_current_actor),
):
    if isinstance(actor, Student):
        return ActorResponse(
            id=actor.id,
            role="etudiant",
            nom=actor.nom,
            prenom=actor.prenom,
        )

    return ActorResponse(
        id=actor.id,
        role=actor.role,
        nom=actor.nom,
        committee_id=actor.committee_id,
        permission=actor.permission,
    )
