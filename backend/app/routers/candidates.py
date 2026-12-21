import uuid
from io import BytesIO
from pathlib import Path
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import Actor, ensure_candidate_writer, ensure_election_scope, staff_roles
from app.core.database import get_db
from app.models.candidate import Candidate
from app.models.election import Election
from app.schemas.candidate import CandidateCreate, CandidateResponse, CandidateUpdate
from app.services.audit import log_action

router = APIRouter(
    prefix="/elections/{election_id}/candidates", tags=["Partis et candidats"]
)
reader = staff_roles("admin", "comite", "auditeur")
writer = staff_roles("admin", "comite")

UPLOAD_DIR = Path("/app/uploads")
MAX_SIZE = 5 * 1024 * 1024
FORMATS = {"PNG": "png", "JPEG": "jpg", "WEBP": "webp"}
DUP_NUMBER = "Ce numéro est déjà utilisé dans cette élection"


async def _election_for_write(db: AsyncSession, actor: Actor, election_id: UUID) -> Election:
    election = await db.get(Election, election_id)
    if not election:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Élection introuvable")
    ensure_election_scope(actor, election)
    ensure_candidate_writer(actor)
    if election.statut != "brouillon":
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Les candidats ne sont modifiables que tant que l'élection est en brouillon",
        )
    return election


async def _get_candidate(db: AsyncSession, election_id: UUID, candidate_id: UUID) -> Candidate:
    candidate = await db.get(Candidate, candidate_id)
    if not candidate or candidate.election_id != election_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Candidat introuvable")
    return candidate


@router.post("", response_model=CandidateResponse, status_code=status.HTTP_201_CREATED)
async def create_candidate(
    election_id: UUID,
    data: CandidateCreate,
    actor: Actor = Depends(writer),
    db: AsyncSession = Depends(get_db),
):
    await _election_for_write(db, actor, election_id)
    candidate = Candidate(election_id=election_id, **data.model_dump())
    db.add(candidate)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, DUP_NUMBER)
    await log_action(db, actor.id, "candidat.cree", {
        "election_id": str(election_id), "candidate_id": str(candidate.id),
        "libelle": candidate.libelle,
    })
    await db.commit()
    await db.refresh(candidate)
    return candidate


@router.get("", response_model=list[CandidateResponse])
async def list_candidates(
    election_id: UUID, actor: Actor = Depends(reader), db: AsyncSession = Depends(get_db)
):
    election = await db.get(Election, election_id)
    if not election:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Élection introuvable")
    ensure_election_scope(actor, election)
    result = await db.execute(
        select(Candidate)
        .where(Candidate.election_id == election_id)
        .order_by(Candidate.numero, Candidate.libelle)
    )
    return result.scalars().all()


@router.patch("/{candidate_id}", response_model=CandidateResponse)
async def update_candidate(
    election_id: UUID,
    candidate_id: UUID,
    data: CandidateUpdate,
    actor: Actor = Depends(writer),
    db: AsyncSession = Depends(get_db),
):
    await _election_for_write(db, actor, election_id)
    candidate = await _get_candidate(db, election_id, candidate_id)
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(candidate, field, value)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, DUP_NUMBER)
    await log_action(db, actor.id, "candidat.modifie", {
        "election_id": str(election_id), "candidate_id": str(candidate_id),
        "champs": sorted(changes.keys()),
    })
    await db.commit()
    await db.refresh(candidate)
    return candidate


@router.post("/{candidate_id}/image/{kind}", response_model=CandidateResponse)
async def upload_image(
    election_id: UUID,
    candidate_id: UUID,
    kind: Literal["affiche", "photo"],
    file: UploadFile,
    actor: Actor = Depends(writer),
    db: AsyncSession = Depends(get_db),
):
    await _election_for_write(db, actor, election_id)
    candidate = await _get_candidate(db, election_id, candidate_id)

    content = await file.read(MAX_SIZE + 1)
    if len(content) > MAX_SIZE:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Image trop lourde (5 Mo max)")
    try:
        img = Image.open(BytesIO(content))
        fmt = img.format
        img.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Fichier image invalide")
    if fmt not in FORMATS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Formats acceptés : PNG, JPG, WEBP")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{FORMATS[fmt]}"
    img.save(UPLOAD_DIR / filename, format=fmt)  # ré-encodage : supprime tout contenu caché

    attr = "affiche_url" if kind == "affiche" else "photo_url"
    old = getattr(candidate, attr)
    setattr(candidate, attr, f"/uploads/{filename}")
    await log_action(db, actor.id, "candidat.image", {
        "election_id": str(election_id), "candidate_id": str(candidate_id), "type": kind,
    })
    await db.commit()
    if old:
        (UPLOAD_DIR / Path(old).name).unlink(missing_ok=True)
    await db.refresh(candidate)
    return candidate


@router.delete("/{candidate_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_candidate(
    election_id: UUID,
    candidate_id: UUID,
    actor: Actor = Depends(writer),
    db: AsyncSession = Depends(get_db),
):
    await _election_for_write(db, actor, election_id)
    candidate = await _get_candidate(db, election_id, candidate_id)
    await log_action(db, actor.id, "candidat.supprime", {
        "election_id": str(election_id), "candidate_id": str(candidate_id),
        "libelle": candidate.libelle,
    })
    await db.delete(candidate)
    await db.commit()