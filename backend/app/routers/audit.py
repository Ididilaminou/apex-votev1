from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import staff_roles
from app.core.database import get_db
from app.models.audit_log import AuditLog
from app.services.audit import verify_chain

router = APIRouter(
    prefix="/audit",
    tags=["Audit"],
    dependencies=[Depends(staff_roles("admin", "auditeur"))],
)


class AuditEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    acteur_id: UUID | None
    action: str
    details: dict | None
    date: datetime
    hash: str


@router.get("", response_model=list[AuditEntry])
async def list_audit(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AuditLog).order_by(AuditLog.id.desc()).offset(skip).limit(limit))
    return result.scalars().all()


@router.get("/verify")
async def verify(db: AsyncSession = Depends(get_db)):
    return await verify_chain(db)