from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import Actor, ensure_election_scope, ensure_presence_agent, staff_roles
from app.core.database import get_db
from app.models.election import Election
from app.models.participation import Participation
from app.models.student import Student
from app.services.audit import log_action
from app.services.presence import take_ticket, upsert_grant

router = APIRouter(prefix="/presence", tags=["Présence"])
agent = staff_roles("admin", "comite")


class ConfirmPresence(BaseModel):
    code: str | None = Field(default=None, min_length=8, max_length=8)
    election_id: UUID | None = None
    matricule: str | None = Field(default=None, min_length=1, max_length=30)

    @model_validator(mode="after")
    def one_channel(self):
        by_code = bool(self.code)
        by_roll = bool(self.election_id and self.matricule)
        if by_code == by_roll:
            raise ValueError("Indiquez soit un code de présence, soit un scrutin et un matricule")
        return self


async def _open_presentiel(db: AsyncSession, election_id: UUID) -> Election:
    election = await db.get(Election, election_id)
    if not election:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Élection introuvable")
    if election.mode_vote != "presentiel":
        raise HTTPException(status.HTTP_409_CONFLICT, "Ce scrutin ne demande pas de contrôle de présence")
    if election.statut != "ouverte":
        raise HTTPException(status.HTTP_409_CONFLICT, "Le scrutin n'est pas ouvert")
    return election


@router.post("/confirm")
async def confirm_presence(
    data: ConfirmPresence,
    actor: Actor = Depends(agent),
    db: AsyncSession = Depends(get_db),
):
    ensure_presence_agent(actor)
    mode = "qr"
    if data.code:
        ticket = await take_ticket(db, data.code)
        if not ticket:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Code inconnu, expiré ou déjà utilisé")
        election = await _open_presentiel(db, ticket.election_id)
        student_id = ticket.student_id
    else:
        mode = "manuel"
        election = await _open_presentiel(db, data.election_id)
        student = await db.scalar(
            select(Student).where(Student.matricule == data.matricule.strip())
        )
        if not student or not student.actif:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Étudiant introuvable ou inactif")
        if election.classe_cible and (student.classe or "").strip().lower() != election.classe_cible.strip().lower():
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cet étudiant n'est pas éligible à ce scrutin")
        student_id = student.id

    ensure_election_scope(actor, election)
    if await db.get(Participation, (election.id, student_id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Cet étudiant a déjà voté")

    grant = await upsert_grant(db, election.id, student_id, actor.id)
    await log_action(db, actor.id, "presence.autorisee", {
        "election_id": str(election.id),
        "student_id": str(student_id),
        "mode": mode,
    })
    await db.commit()
    return {
        "message": "Présence confirmée. L'étudiant peut voter pendant 15 minutes.",
        "election_id": str(election.id),
        "expire": grant.expires_at.isoformat(),
    }
