import hashlib
import json
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit_log import AuditLog

GENESIS = "0" * 64


def _digest(prev: str, acteur: UUID | None, action: str, details: dict | None, date: datetime) -> str:
    payload = json.dumps(
        {
            "prev": prev,
            "acteur": str(acteur) if acteur else None,
            "action": action,
            "details": details,
            "date": date.astimezone(timezone.utc).isoformat(),
        },
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode()).hexdigest()


async def log_action(
    db: AsyncSession, acteur_id: UUID | None, action: str, details: dict | None = None
) -> None:
    """À appeler AVANT le commit : l'audit et l'action sont validés ensemble."""
    await db.execute(text("SELECT pg_advisory_xact_lock(727001)"))  # sérialise la chaîne
    last = await db.scalar(select(AuditLog.hash).order_by(AuditLog.id.desc()).limit(1))
    prev = last or GENESIS
    now = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            acteur_id=acteur_id,
            action=action,
            details=details,
            prev_hash=prev,
            hash=_digest(prev, acteur_id, action, details, now),
            date=now,
        )
    )


async def verify_chain(db: AsyncSession) -> dict:
    rows = (await db.execute(select(AuditLog).order_by(AuditLog.id))).scalars().all()
    prev = GENESIS
    for r in rows:
        if r.prev_hash != prev or r.hash != _digest(prev, r.acteur_id, r.action, r.details, r.date):
            return {"valide": False, "premiere_anomalie_id": r.id, "entrees": len(rows)}
        prev = r.hash
    return {"valide": True, "entrees": len(rows), "dernier_hash": prev}


async def last_hash(db: AsyncSession) -> str:
    return await db.scalar(select(AuditLog.hash).order_by(AuditLog.id.desc()).limit(1)) or GENESIS