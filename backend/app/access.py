from dataclasses import dataclass
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.models.election import Election
from app.models.user import User

bearer = HTTPBearer()
CANDIDATE_WRITERS = {"responsable", "gestionnaire_candidatures"}
ELECTION_CLOSERS = {"responsable", "secretaire", "superviseur"}
PRESENCE_AGENTS = {"responsable", "secretaire", "superviseur"}


@dataclass
class Actor:
    id: UUID
    role: str
    committee_id: UUID | None
    permission: str | None


async def current_staff(
    creds: HTTPAuthorizationCredentials = Depends(bearer),
    db: AsyncSession = Depends(get_db),
) -> Actor:
    try:
        payload = jwt.decode(creds.credentials, settings.secret_key, algorithms=["HS256"])
        user_id = UUID(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session invalide ou expirée")
    if payload.get("type") != "access" or payload.get("role") not in ("admin", "comite", "auditeur"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Accès réservé au personnel")
    user = await db.get(User, user_id)
    if not user or not user.actif or user.role != payload["role"]:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Compte inactif ou modifié")
    return Actor(user.id, user.role, user.committee_id, user.permission)


def staff_roles(*roles: str):
    async def dependency(actor: Actor = Depends(current_staff)) -> Actor:
        if actor.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Accès refusé pour votre rôle")
        return actor

    return dependency


def ensure_election_scope(actor: Actor, election: Election) -> None:
    if actor.role == "comite" and election.committee_id != actor.committee_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cette élection n'est pas attribuée à votre comité")


def ensure_candidate_writer(actor: Actor) -> None:
    if actor.role == "admin":
        return
    if actor.role == "comite" and actor.permission in CANDIDATE_WRITERS:
        return
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Votre permission ne permet pas de modifier les candidats")


def ensure_election_creator(actor: Actor) -> None:
    if actor.role == "admin":
        return
    if actor.role == "comite" and actor.permission == "responsable":
        return
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Seul le responsable du comité peut créer un scrutin")


def ensure_presence_agent(actor: Actor) -> None:
    if actor.role == "admin":
        return
    if actor.role == "comite" and actor.permission in PRESENCE_AGENTS:
        return
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Votre permission ne permet pas de contrôler la présence")


def ensure_election_closer(actor: Actor) -> None:
    if actor.role == "admin":
        return
    if actor.role == "comite" and actor.permission in ELECTION_CLOSERS:
        return
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Votre permission ne permet pas de clôturer ce scrutin")