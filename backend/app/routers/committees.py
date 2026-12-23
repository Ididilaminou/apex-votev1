from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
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