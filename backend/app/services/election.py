import asyncio
import logging

from sqlalchemy import func, select

from app.core.database import SessionLocal
from app.models.election import Election
from app.services.audit import log_action

log = logging.getLogger("apex.autoclose")


async def auto_close_loop() -> None:
    while True:
        try:
            async with SessionLocal() as db:
                rows = (await db.execute(
                    select(Election)
                    .where(Election.statut == "ouverte", Election.fermeture <= func.now())
                    .with_for_update(skip_locked=True)
                )).scalars().all()
                for election in rows:
                    election.statut = "close"
                    await log_action(db, None, "scrutin.cloture_auto",
                                     {"election_id": str(election.id)})
                await db.commit()
        except Exception:
            log.exception("Erreur de clôture automatique")
        await asyncio.sleep(30)