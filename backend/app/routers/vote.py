import hashlib
from datetime import datetime, timezone
from uuid import UUID, uuid4

import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.models.ballot import Ballot
from app.models.ballot_selection import BallotSelection
from app.models.candidate import Candidate
from app.models.election import Election
from app.models.participation import Participation
from app.models.presence import PresenceGrant
from app.models.student import Student
from app.schemas.candidate import CandidateResponse
from app.services.presence import grant_is_live, issue_ticket, qr_png_base64

router = APIRouter(prefix="/vote", tags=["Vote"])
bearer = HTTPBearer()


async def current_student(
    creds: HTTPAuthorizationCredentials = Depends(bearer),
    db: AsyncSession = Depends(get_db),
) -> Student:
    try:
        payload = jwt.decode(creds.credentials, settings.secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session invalide ou expirée")
    if payload.get("type") != "access" or payload.get("role") != "etudiant":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Réservé aux étudiants")
    student = await db.get(Student, UUID(payload["sub"]))
    if not student or not student.actif:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Compte inactif")
    return student


def _is_open(e: Election) -> bool:
    now = datetime.now(timezone.utc)
    return e.statut == "ouverte" and e.ouverture <= now < e.fermeture


def _is_eligible(s: Student, e: Election) -> bool:
    if e.classe_cible is None:
        return True
    return (s.classe or "").strip().lower() == e.classe_cible.strip().lower()


async def _open_election_for(db: AsyncSession, student: Student, election_id: UUID) -> Election:
    election = await db.get(Election, election_id)
    if not election:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Élection introuvable")
    if not _is_open(election):
        raise HTTPException(status.HTTP_409_CONFLICT, "Le scrutin n'est pas ouvert")
    if not _is_eligible(student, election):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Vous n'êtes pas éligible à ce scrutin")
    return election


class OpenElection(BaseModel):
    id: UUID
    nom: str
    type: str
    mode_vote: str
    fermeture: datetime
    a_vote: bool


class BallotView(BaseModel):
    election_id: UUID
    nom: str
    mode_vote: str
    max_choix: int
    vote_blanc: bool
    choix: list[CandidateResponse]


class VoteRequest(BaseModel):
    candidate_ids: list[UUID] = Field(default_factory=list, max_length=20)
    blank: bool = False


@router.get("/elections", response_model=list[OpenElection])
async def my_open_elections(
    student: Student = Depends(current_student), db: AsyncSession = Depends(get_db)
):
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(Election).where(
            Election.statut == "ouverte",
            Election.ouverture <= now,
            Election.fermeture > now,
        )
    )
    voted = set(
        (await db.execute(
            select(Participation.election_id).where(Participation.student_id == student.id)
        )).scalars()
    )
    return [
        OpenElection(
            id=e.id, nom=e.nom, type=e.type, mode_vote=e.mode_vote,
            fermeture=e.fermeture, a_vote=e.id in voted,
        )
        for e in result.scalars()
        if _is_eligible(student, e)
    ]


@router.get("/elections/{election_id}/ballot", response_model=BallotView)
async def get_ballot(
    election_id: UUID,
    student: Student = Depends(current_student),
    db: AsyncSession = Depends(get_db),
):
    election = await _open_election_for(db, student, election_id)
    already = await db.get(Participation, (election_id, student.id))
    if already:
        raise HTTPException(status.HTTP_409_CONFLICT, "Vous avez déjà voté")
    result = await db.execute(
        select(Candidate)
        .where(Candidate.election_id == election_id)
        .order_by(Candidate.numero, Candidate.libelle)
    )
    return BallotView(
        election_id=election.id, nom=election.nom, mode_vote=election.mode_vote,
        max_choix=election.max_choix,
        vote_blanc=election.vote_blanc, choix=result.scalars().all(),
    )


@router.post("/elections/{election_id}", status_code=status.HTTP_201_CREATED)
async def cast_vote(
    election_id: UUID,
    data: VoteRequest,
    student: Student = Depends(current_student),
    db: AsyncSession = Depends(get_db),
):
    election = await _open_election_for(db, student, election_id)
    if election.mode_vote == "presentiel":
        grant = await db.get(PresenceGrant, (election_id, student.id), with_for_update=True)
        if grant is None or not grant_is_live(grant):
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                "Présence non confirmée. Présentez votre code à un agent du bureau de vote.",
            )
        grant.consumed = True

    ids = set(data.candidate_ids)
    if len(ids) != len(data.candidate_ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choix en double")
    if data.blank:
        if not election.vote_blanc:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le vote blanc n'est pas autorisé")
        if ids:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Un vote blanc ne contient aucun choix")
    else:
        if not 1 <= len(ids) <= election.max_choix:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                f"Sélectionnez entre 1 et {election.max_choix} choix",
            )
        valid = await db.scalar(
            select(func.count()).select_from(Candidate).where(
                Candidate.election_id == election_id, Candidate.id.in_(ids)
            )
        )
        if valid != len(ids):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choix invalide pour cette élection")

    ballot_id = uuid4()
    digest = hashlib.sha256(
        f"{ballot_id}|{election_id}|{data.blank}|{sorted(map(str, ids))}".encode()
    ).hexdigest()

    try:
        # La clé primaire (election_id, student_id) rend le double vote impossible,
        # même avec des requêtes simultanées.
        db.add(Participation(election_id=election_id, student_id=student.id, a_vote=True))
        await db.flush()
        db.add(Ballot(id=ballot_id, election_id=election_id, is_blank=data.blank, hash_integrite=digest))
        await db.flush()
        for cid in ids:
            db.add(BallotSelection(election_id=election_id, ballot_id=ballot_id, candidate_id=cid))
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Vous avez déjà voté")

    return {"message": "Votre vote a bien été enregistré"}


class PresenceStatus(BaseModel):
    requis: bool
    autorise: bool
    expire: datetime | None = None


class PresenceTicketOut(BaseModel):
    code: str
    qr_png_base64: str
    expire: datetime


@router.get("/elections/{election_id}/presence", response_model=PresenceStatus)
async def presence_status(
    election_id: UUID,
    student: Student = Depends(current_student),
    db: AsyncSession = Depends(get_db),
):
    election = await _open_election_for(db, student, election_id)
    if election.mode_vote != "presentiel":
        return PresenceStatus(requis=False, autorise=True)
    grant = await db.get(PresenceGrant, (election_id, student.id))
    live = grant_is_live(grant)
    return PresenceStatus(
        requis=True,
        autorise=live,
        expire=grant.expires_at if live else None,
    )


@router.post("/elections/{election_id}/presence/ticket", response_model=PresenceTicketOut)
async def presence_ticket(
    election_id: UUID,
    student: Student = Depends(current_student),
    db: AsyncSession = Depends(get_db),
):
    election = await _open_election_for(db, student, election_id)
    if election.mode_vote != "presentiel":
        raise HTTPException(status.HTTP_409_CONFLICT, "Ce scrutin est à distance")
    if await db.get(Participation, (election_id, student.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Vous avez déjà voté")
    code, expire = await issue_ticket(db, election.id, student.id)
    await db.commit()
    return PresenceTicketOut(code=code, qr_png_base64=qr_png_base64(code), expire=expire)

class PublishedElection(BaseModel):
    id: UUID
    nom: str


@router.get("/results", response_model=list[PublishedElection])
async def published_elections(
    student: Student = Depends(current_student), db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Election).where(Election.statut == "publiee").order_by(Election.fermeture.desc())
    )
    return [PublishedElection(id=e.id, nom=e.nom) for e in result.scalars()]