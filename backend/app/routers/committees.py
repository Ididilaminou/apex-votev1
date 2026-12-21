from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.deps import require_roles
from app.models.committee import Committee
from app.schemas.committee import (
    CommitteeCreate,
    CommitteeResponse,
    CommitteeUpdate,
)

router = APIRouter(
    prefix="/committees",
    tags=["Comités"],
    dependencies=[Depends(require_roles("admin"))],
)


@router.post("", response_model=CommitteeResponse, status_code=status.HTTP_201_CREATED)
async def create_committee(data: CommitteeCreate, db: AsyncSession = Depends(get_db)):
    committee = Committee(**data.model_dump())
    db.add(committee)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Un comité porte déjà ce nom")
    await db.refresh(committee)
    return committee


@router.get("", response_model=list[CommitteeResponse])
async def list_committees(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Committee).order_by(Committee.nom))
    return result.scalars().all()


@router.get("/{committee_id}", response_model=CommitteeResponse)
async def get_committee(committee_id: UUID, db: AsyncSession = Depends(get_db)):
    committee = await db.get(Committee, committee_id)
    if not committee:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comité introuvable")
    return committee


@router.patch("/{committee_id}", response_model=CommitteeResponse)
async def update_committee(
    committee_id: UUID, data: CommitteeUpdate, db: AsyncSession = Depends(get_db)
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