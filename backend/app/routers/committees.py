import uuid
from io import BytesIO
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.access import Actor, staff_roles
from app.models.committee import Committee
from app.schemas.committee import (
    CommitteeCreate,
    CommitteeResponse,
    CommitteeUpdate,
)
from app.services.audit import log_action

router = APIRouter(prefix="/committees", tags=["Comités"])
committee_staff = staff_roles("admin", "comite")
admin_only = staff_roles("admin")
UPLOAD_DIR = Path("/app/uploads")
MAX_LOGO_SIZE = 5 * 1024 * 1024
IMAGE_FORMATS = {"PNG": "png", "JPEG": "jpg", "WEBP": "webp"}


@router.post("", response_model=CommitteeResponse, status_code=status.HTTP_201_CREATED)
async def create_committee(
    data: CommitteeCreate,
    actor: Actor = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
):
    committee = Committee(**data.model_dump())
    db.add(committee)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Un comité porte déjà ce nom")
    await log_action(
        db,
        actor.id,
        "comite.cree",
        {"committee_id": str(committee.id), "nom": committee.nom},
    )
    await db.commit()
    await db.refresh(committee)
    return committee


@router.get("", response_model=list[CommitteeResponse])
async def list_committees(
    actor: Actor = Depends(committee_staff),
    db: AsyncSession = Depends(get_db),
):
    query = select(Committee).order_by(Committee.nom)
    if actor.role == "comite":
        query = query.where(Committee.id == actor.committee_id)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{committee_id}", response_model=CommitteeResponse)
async def get_committee(
    committee_id: UUID,
    actor: Actor = Depends(committee_staff),
    db: AsyncSession = Depends(get_db),
):
    committee = await db.get(Committee, committee_id)
    if not committee:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comité introuvable")
    if actor.role == "comite" and committee.id != actor.committee_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Ce comité ne relève pas de votre espace")
    return committee


@router.patch("/{committee_id}", response_model=CommitteeResponse)
async def update_committee(
    committee_id: UUID,
    data: CommitteeUpdate,
    _actor: Actor = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
):
    committee = await db.get(Committee, committee_id)
    if not committee:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comité introuvable")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(committee, field, value)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Un comité porte déjà ce nom")
    await db.refresh(committee)
    return committee


@router.post("/{committee_id}/logo", response_model=CommitteeResponse)
async def upload_committee_logo(
    committee_id: UUID,
    file: UploadFile,
    actor: Actor = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
):
    committee = await db.get(Committee, committee_id)
    if not committee:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comité introuvable")

    content = await file.read(MAX_LOGO_SIZE + 1)
    if len(content) > MAX_LOGO_SIZE:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            "Image trop lourde (5 Mo maximum)",
        )

    try:
        with Image.open(BytesIO(content)) as image:
            image_format = image.format
            if image.width * image.height > 25_000_000:
                raise HTTPException(
                    status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    "Les dimensions de l’image sont trop importantes",
                )
            if image_format not in IMAGE_FORMATS:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    "Formats acceptés : PNG, JPG, WEBP",
                )
            image.load()
            normalized = image.copy()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Fichier image invalide")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{IMAGE_FORMATS[image_format]}"
    normalized.save(UPLOAD_DIR / filename, format=image_format)

    old_logo = committee.logo_url
    committee.logo_url = f"/uploads/{filename}"
    await log_action(
        db,
        actor.id,
        "comite.logo",
        {"committee_id": str(committee.id)},
    )
    await db.commit()
    if old_logo and old_logo.startswith("/uploads/"):
        (UPLOAD_DIR / Path(old_logo).name).unlink(missing_ok=True)
    await db.refresh(committee)
    return committee


@router.delete(
    "/{committee_id}/logo",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_committee_logo(
    committee_id: UUID,
    actor: Actor = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
):
    committee = await db.get(Committee, committee_id)
    if not committee:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comité introuvable")
    if not committee.logo_url:
        return

    old_logo = committee.logo_url
    committee.logo_url = None
    await log_action(
        db,
        actor.id,
        "comite.logo.supprime",
        {"committee_id": str(committee.id)},
    )
    await db.commit()
    if old_logo.startswith("/uploads/"):
        (UPLOAD_DIR / Path(old_logo).name).unlink(missing_ok=True)