import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.student import Student
from app.models.user import User


bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_actor(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
):
    """Identifie l'étudiant ou le membre du personnel connecté."""

    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentification invalide ou expirée.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if credentials is None:
        raise unauthorized

    payload = decode_access_token(credentials.credentials)

    if not payload:
        raise unauthorized

    subject = payload.get("sub")
    role = payload.get("role")

    try:
        actor_id = uuid.UUID(subject)
    except (ValueError, TypeError, AttributeError):
        raise unauthorized

    if role == "etudiant":
        result = await db.execute(
            select(Student).where(
                Student.id == actor_id,
                Student.actif.is_(True),
            )
        )
        actor = result.scalar_one_or_none()

    elif role in {"admin", "comite", "auditeur"}:
        result = await db.execute(
            select(User).where(
                User.id == actor_id,
                User.actif.is_(True),
                User.role == role,
            )
        )
        actor = result.scalar_one_or_none()

    else:
        raise unauthorized

    if actor is None:
        raise unauthorized

    return actor


def require_roles(*allowed_roles: str):
    """Protège une route en fonction du rôle autorisé."""

    async def role_checker(
        actor=Depends(get_current_actor),
    ):
        actor_role = "etudiant" if isinstance(actor, Student) else actor.role

        if actor_role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Vous n'avez pas les permissions nécessaires.",
            )

        return actor

    return role_checker
