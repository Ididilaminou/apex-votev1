import hashlib
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ballot import Ballot
from app.models.ballot_selection import BallotSelection
from app.models.candidate import Candidate
from app.models.election import Election
from app.models.participation import Participation
from app.models.student import Student


class ClassStat(BaseModel):
    classe: str
    eligibles: int
    ont_vote: int
    restants: int


class ParticipationReport(BaseModel):
    eligibles: int
    votants: int
    restants: int
    taux: float
    par_classe: list[ClassStat]


class CandidateResult(BaseModel):
    candidate_id: UUID
    libelle: str
    voix: int
    pourcentage: float


class ResultReport(BaseModel):
    election_id: UUID
    nom: str
    statut: str
    votants: int
    bulletins: int
    blancs: int
    exprimes: int
    resultats: list[CandidateResult]
    egalite_en_tete: bool
    integrite_ok: bool
    anomalies: list[str]


def _eligible_filter(election: Election):
    conds = [Student.actif.is_(True)]
    if election.classe_cible:
        conds.append(func.lower(Student.classe) == election.classe_cible.lower())
    return conds


async def participation_report(db: AsyncSession, election: Election) -> ParticipationReport:
    conds = _eligible_filter(election)
    elig_rows = (await db.execute(
        select(func.coalesce(Student.classe, "Sans classe"), func.count(Student.id))
        .where(*conds).group_by(Student.classe)
    )).all()
    voted_rows = dict((await db.execute(
        select(func.coalesce(Student.classe, "Sans classe"), func.count(Student.id))
        .join(Participation, Participation.student_id == Student.id)
        .where(Participation.election_id == election.id, Participation.a_vote.is_(True))
        .group_by(Student.classe)
    )).all())

    stats = [
        ClassStat(classe=c, eligibles=n, ont_vote=voted_rows.get(c, 0),
                  restants=max(n - voted_rows.get(c, 0), 0))
        for c, n in sorted(elig_rows)
    ]
    eligibles = sum(s.eligibles for s in stats)
    votants = await db.scalar(
        select(func.count()).select_from(Participation)
        .where(Participation.election_id == election.id, Participation.a_vote.is_(True))
    )
    return ParticipationReport(
        eligibles=eligibles, votants=votants, restants=max(eligibles - votants, 0),
        taux=round(100 * votants / eligibles, 2) if eligibles else 0.0,
        par_classe=stats,
    )


async def compute_report(db: AsyncSession, election: Election) -> ResultReport:
    eid = election.id
    anomalies: list[str] = []

    votants = await db.scalar(
        select(func.count()).select_from(Participation)
        .where(Participation.election_id == eid, Participation.a_vote.is_(True))
    )
    bulletins = await db.scalar(select(func.count()).select_from(Ballot).where(Ballot.election_id == eid))
    blancs = await db.scalar(
        select(func.count()).select_from(Ballot)
        .where(Ballot.election_id == eid, Ballot.is_blank.is_(True))
    )
    exprimes = bulletins - blancs

    if votants != bulletins:
        anomalies.append(f"{votants} droits de vote utilisés mais {bulletins} bulletins enregistrés")

    # Recalcul de l'empreinte de chaque bulletin (détecte toute modification en base)
    sel_rows = (await db.execute(
        select(BallotSelection.ballot_id, BallotSelection.candidate_id)
        .where(BallotSelection.election_id == eid)
    )).all()
    by_ballot: dict[UUID, list[str]] = {}
    for bid, cid in sel_rows:
        by_ballot.setdefault(bid, []).append(str(cid))
    ballots = (await db.execute(
        select(Ballot.id, Ballot.is_blank, Ballot.hash_integrite).where(Ballot.election_id == eid)
    )).all()
    for bid, is_blank, stored in ballots:
        ids = sorted(by_ballot.get(bid, []))
        expected = hashlib.sha256(f"{bid}|{eid}|{is_blank}|{ids}".encode()).hexdigest()
        if expected != stored:
            anomalies.append("Un bulletin a une empreinte invalide (modification suspectée)")
            break

        rows = (await db.execute(
        select(Candidate.id, Candidate.libelle, func.count(BallotSelection.id))
        .outerjoin(BallotSelection, BallotSelection.candidate_id == Candidate.id)
        .where(Candidate.election_id == eid)
        .group_by(Candidate.id, Candidate.libelle)
        .order_by(func.count(BallotSelection.id).desc(), Candidate.libelle)
    )).all()
    resultats = [
        CandidateResult(
            candidate_id=cid, libelle=lib, voix=n,
            pourcentage=round(100 * n / exprimes, 2) if exprimes else 0.0,
        )
        for cid, lib, n in rows
    ]
    egalite = len(resultats) > 1 and resultats[0].voix == resultats[1].voix and resultats[0].voix > 0

    return ResultReport(
        election_id=eid, nom=election.nom, statut=election.statut,
        votants=votants, bulletins=bulletins, blancs=blancs, exprimes=exprimes,
        resultats=resultats, egalite_en_tete=egalite,
        integrite_ok=not anomalies, anomalies=anomalies,
    )