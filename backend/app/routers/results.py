from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import Actor, ensure_election_scope, staff_roles
from app.core.database import get_db
from app.models.committee import Committee
from app.models.election import Election
from app.models.student import Student
from app.routers.vote import current_student
from app.services.audit import last_hash, log_action
from app.services.pdf import build_pv
from app.services.tallying import (
    ParticipationReport, ResultReport, compute_report, participation_report,
)

router = APIRouter(prefix="/results", tags=["Résultats"])
admin_only = staff_roles("admin")
any_staff = staff_roles("admin", "comite", "auditeur")


async def _election(db: AsyncSession, election_id: UUID) -> Election:
    election = await db.get(Election, election_id)
    if not election:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Élection introuvable")
    return election


@router.get("/{election_id}/report", response_model=ResultReport)
async def election_report(
    election_id: UUID, actor: Actor = Depends(any_staff), db: AsyncSession = Depends(get_db)
):
    election = await _election(db, election_id)
    ensure_election_scope(actor, election)
    if election.statut not in ("depouillee", "publiee"):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Les résultats ne sont disponibles qu'après dépouillement",
        )
    return await compute_report(db, election)


@router.get("/{election_id}/participation", response_model=ParticipationReport)
async def participation(
    election_id: UUID, actor: Actor = Depends(any_staff), db: AsyncSession = Depends(get_db)
):
    election = await _election(db, election_id)
    ensure_election_scope(actor, election)
    if election.statut not in ("close", "depouillee", "publiee"):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Les statistiques de participation ne sont disponibles qu'après clôture du scrutin",
        )
    return await participation_report(db, election)


@router.post("/{election_id}/tally", response_model=ResultReport)
async def tally(
    election_id: UUID, actor: Actor = Depends(admin_only), db: AsyncSession = Depends(get_db)
):
    election = await _election(db, election_id)
    if election.statut not in ("close", "depouillee"):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Le dépouillement n'est possible qu'après la clôture du scrutin",
        )
    report = await compute_report(db, election)
    if election.statut == "close":
        election.statut = "depouillee"
        report.statut = "depouillee"
    await log_action(db, actor.id, "scrutin.depouille", {
        "election_id": str(election_id), "bulletins": report.bulletins,
        "integrite_ok": report.integrite_ok,
    })
    await db.commit()
    return report


@router.post("/{election_id}/publish", response_model=ResultReport)
async def publish(
    election_id: UUID, actor: Actor = Depends(admin_only), db: AsyncSession = Depends(get_db)
):
    election = await _election(db, election_id)
    if election.statut != "depouillee":
        raise HTTPException(status.HTTP_409_CONFLICT, "Dépouillez d'abord le scrutin")
    report = await compute_report(db, election)
    if not report.integrite_ok:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Publication bloquée, anomalies détectées : {report.anomalies}",
        )
    election.statut = "publiee"
    report.statut = "publiee"
    await log_action(db, actor.id, "resultats.publies", {"election_id": str(election_id)})
    await db.commit()
    return report


@router.get("/{election_id}/pv")
async def procès_verbal(
    election_id: UUID, actor: Actor = Depends(any_staff), db: AsyncSession = Depends(get_db)
):
    election = await _election(db, election_id)
    ensure_election_scope(actor, election)
    if election.statut not in ("depouillee", "publiee"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Le PV n'est disponible qu'après dépouillement")
    committee = await db.get(Committee, election.committee_id)
    report = await compute_report(db, election)
    part = await participation_report(db, election)
    pdf, empreinte = build_pv(election, committee.nom if committee else "-", part, report,
                              await last_hash(db))
    await log_action(db, actor.id, "pv.genere",
                     {"election_id": str(election_id), "empreinte_resultats": empreinte})
    await db.commit()
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="PV_{election_id}.pdf"'},
    )


@router.get("/{election_id}", response_model=ResultReport)
async def published_results(
    election_id: UUID,
    student: Student = Depends(current_student),
    db: AsyncSession = Depends(get_db),
):
    election = await _election(db, election_id)
    if election.statut != "publiee":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Les résultats ne sont pas encore publiés")
    return await compute_report(db, election)