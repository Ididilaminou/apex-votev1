import base64
import hashlib
import io
import secrets
from datetime import datetime, timedelta, timezone

import qrcode
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.presence import PresenceGrant, PresenceTicket

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
TICKET_SECONDS = 90
GRANT_MINUTES = 15


def new_code() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(8))


def hash_code(code: str) -> str:
    return hashlib.sha256(code.strip().upper().encode()).hexdigest()


def qr_png_base64(code: str) -> str:
    img = qrcode.make(code)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode()


def grant_deadline(now: datetime | None = None) -> datetime:
    return (now or datetime.now(timezone.utc)) + timedelta(minutes=GRANT_MINUTES)


def ticket_deadline(now: datetime | None = None) -> datetime:
    return (now or datetime.now(timezone.utc)) + timedelta(seconds=TICKET_SECONDS)


async def issue_ticket(db: AsyncSession, election_id, student_id) -> tuple[str, datetime]:
    now = datetime.now(timezone.utc)
    code = new_code()
    db.add(
        PresenceTicket(
            election_id=election_id,
            student_id=student_id,
            code_hash=hash_code(code),
            expires_at=ticket_deadline(now),
        )
    )
    await db.flush()
    return code, ticket_deadline(now)


async def take_ticket(db: AsyncSession, code: str) -> PresenceTicket | None:
    now = datetime.now(timezone.utc)
    ticket = await db.scalar(
        select(PresenceTicket)
        .where(
            PresenceTicket.code_hash == hash_code(code),
            PresenceTicket.consumed.is_(False),
            PresenceTicket.expires_at > now,
        )
        .with_for_update()
    )
    if ticket:
        ticket.consumed = True
    return ticket


async def upsert_grant(db: AsyncSession, election_id, student_id, actor_id) -> PresenceGrant:
    now = datetime.now(timezone.utc)
    grant = await db.get(PresenceGrant, (election_id, student_id), with_for_update=True)
    deadline = grant_deadline(now)
    if grant is None:
        grant = PresenceGrant(
            election_id=election_id,
            student_id=student_id,
            granted_by=actor_id,
            expires_at=deadline,
            consumed=False,
        )
        db.add(grant)
    else:
        grant.granted_by = actor_id
        grant.expires_at = deadline
        grant.consumed = False
    await db.flush()
    return grant


def grant_is_live(grant: PresenceGrant | None, now: datetime | None = None) -> bool:
    if grant is None or grant.consumed:
        return False
    return grant.expires_at > (now or datetime.now(timezone.utc))
