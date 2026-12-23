from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import (
    Actor,
    ensure_election_closer,
    ensure_election_creator,
    ensure_election_scope,
    staff_roles,
)
from app.core.database import get_db
from app.models.candidate import Candidate
from app.models.committee import Committee
from app.models.election import Election
from app.schemas.election import ElectionCreate, ElectionResponse
from app.services.audit import log_action

router = APIRouter(prefix="/elections", tags=["Gestion des élections"])
any_staff = staff_roles("admin", "comite", "auditeur")
admin_only = staff_roles("admin")


class ElectionUpdate(BaseModel):
    nom: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = None
    committee_id: UUID | None = None
    ouverture: datetime | None = None
    fermeture: datetime | None = None
    classe_cible: str | None = Field(default=None, max_length=50)
    max_choix: int | None = Field(default=None, ge=1)
    vote_blanc: bool | None = None
    mode_vote: str | None = Field(default=None, pattern="^(presentiel|distance)$")

    @field_validator("ouverture", "fermeture")
    @classmethod
    def must_have_timezone(cls, v):
        if v is not None and v.tzinfo is None:
            raise ValueError("La date doit contenir un fuseau horaire")
        return v


async def _get_or_404(db: AsyncSession, election_id: UUID) -> Election:
    election = await db.get(Election, election_id)
    if not election:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Élection introuvable")
    return election


async def _check_committee(db: AsyncSession, committee_id: UUID) -> None:
    committee = await db.get(Committee, committee_id)
    if not committee or not committee.actif:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Comité introuvable ou inactif")


@router.post("", response_model=ElectionResponse, status_code=status.HTTP_201_CREATED)
async def create_election(
    data: ElectionCreate,
    actor: Actor = Depends(staff_roles("admin", "comite")),
    db: AsyncSession = Depends(get_db),
):
    ensure_election_creator(actor)
    if actor.role == "comite" and data.committee_id != actor.committee_id:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Vous ne pouvez créer un scrutin que pour votre propre comité",
        )
    await _check_committee(db, data.committee_id)
    election = Election(**data.model_dump())
    db.add(election)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Paramètres d'élection invalides")
    await log_action(db, actor.id, "election.creee",
                     {"election_id": str(election.id), "nom": election.nom})
    await db.commit()
    await db.refresh(election)
    return election


@router.get("", response_model=list[ElectionResponse])
async def list_elections(
    statut: str | None = Query(default=None),
    type: str | None = Query(default=None),
    committee_id: UUID | None = None,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    actor: Actor = Depends(any_staff),
    db: AsyncSession = Depends(get_db),
):
    query = select(Election).order_by(Election.ouverture.desc())
    if actor.role == "comite":
        query = query.where(Election.committee_id == actor.committee_id)
    elif committee_id:
        query = query.where(Election.committee_id == committee_id)
    if statut:
        query = query.where(Election.statut == statut)
    if type:
        query = query.where(Election.type == type)
    result = await db.execute(query.offset(skip).limit(limit))
    return result.scalars().all()


@router.get("/{election_id}", response_model=ElectionResponse)
async def get_election(
    election_id: UUID, actor: Actor = Depends(any_staff), db: AsyncSession = Depends(get_db)
):
    election = await _get_or_404(db, election_id)
    ensure_election_scope(actor, election)
    return election


@router.patch("/{election_id}", response_model=ElectionResponse)
async def update_election(
    election_id: UUID,
    data: ElectionUpdate,
    actor: Actor = Depends(staff_roles("admin", "comite")),
    db: AsyncSession = Depends(get_db),
):
    election = await _get_or_404(db, election_id)
    ensure_election_scope(actor, election)
    ensure_election_creator(actor)
    if election.statut != "brouillon":
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Une élection ne peut être modifiée qu'à l'état brouillon"
        )
    changes = data.model_dump(exclude_unset=True)
    if (
        actor.role == "comite"
        and changes.get("committee_id", election.committee_id) != actor.committee_id
    ):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Vous ne pouvez pas transférer un scrutin hors de votre comité",
        )
    if "committee_id" in changes:
        if changes["committee_id"] is None:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "Un scrutin doit rester rattaché à un comité",
            )
        await _check_committee(db, changes["committee_id"])
    for field, value in changes.items():
        setattr(election, field, value)
    if election.fermeture <= election.ouverture:
        await db.rollback()
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "La fermeture doit être après l'ouverture"
        )
    await log_action(db, actor.id, "election.modifiee",
                     {"election_id": str(election.id), "champs": sorted(changes.keys())})
    await db.commit()
    await db.refresh(election)
    return election


@router.post("/{election_id}/open", response_model=ElectionResponse)
async def open_election(
    election_id: UUID,
    actor: Actor = Depends(staff_roles("admin", "comite")),
    db: AsyncSession = Depends(get_db),
):
    election = await _get_or_404(db, election_id)
    ensure_election_scope(actor, election)
    ensure_election_creator(actor)
    if election.statut != "brouillon":
        raise HTTPException(status.HTTP_409_CONFLICT, "Seul un brouillon peut être ouvert")
    if election.fermeture <= datetime.now(timezone.utc):
        raise HTTPException(status.HTTP_409_CONFLICT, "La date de fermeture est déjà passée")
    count = await db.scalar(
        select(func.count()).select_from(Candidate).where(Candidate.election_id == election_id)
    )
    if count < 2:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Il faut au moins 2 choix (partis, candidats ou réponses) pour ouvrir",
        )
    election.statut = "ouverte"
    await log_action(db, actor.id, "scrutin.ouvert",
                     {"election_id": str(election.id), "choix": count})
    await db.commit()
    await db.refresh(election)
    return election


@router.post("/{election_id}/close", response_model=ElectionResponse)
async def close_election(
    election_id: UUID,
    actor: Actor = Depends(staff_roles("admin", "comite")),
    db: AsyncSession = Depends(get_db),
):
    election = await _get_or_404(db, election_id)
    ensure_election_scope(actor, election)
    ensure_election_closer(actor)
    if election.statut != "ouverte":
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Seule une élection ouverte peut être clôturée"
        )
    election.statut = "close"
    await log_action(db, actor.id, "scrutin.cloture", {"election_id": str(election.id)})
    await db.commit()
    await db.refresh(election)
    return election


@router.delete("/{election_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_election(
    election_id: UUID, actor: Actor = Depends(admin_only), db: AsyncSession = Depends(get_db)
):
    election = await _get_or_404(db, election_id)
    if election.statut != "brouillon":
        raise HTTPException(status.HTTP_409_CONFLICT, "Seul un brouillon peut être supprimé")
    await log_action(db, actor.id, "election.supprimee",
                     {"election_id": str(election.id), "nom": election.nom})
    await db.execute(
        Candidate.__table__.delete().where(Candidate.election_id == election.id)
    )
    await db.delete(election)
    await db.commit()