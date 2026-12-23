import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { formatPercent } from "../utils";

type Published = { id: string; nom: string };
type CandidateResult = {
  candidate_id: string;
  libelle: string;
  voix: number;
  pourcentage: number;
};
type Report = {
  nom: string;
  votants: number;
  blancs: number;
  exprimes: number;
  resultats: CandidateResult[];
  egalite_en_tete: boolean;
};

function leaders(report: Report): CandidateResult[] {
  const max = Math.max(0, ...report.resultats.map((candidate) => candidate.voix));
  return max === 0 ? [] : report.resultats.filter((candidate) => candidate.voix === max);
}

function PublishedResultCard({ election }: { election: Published }) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    api<Report>(`/results/${election.id}`)
      .then((value) => { if (active) setReport(value); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [election.id]);

  const winners = report ? leaders(report) : [];

  return (
    <li className="vt-result-card">
      <div className="vt-result-card-mark" aria-hidden="true">✓</div>
      <div className="vt-result-card-copy">
        <span className="vt-result-eyebrow">Résultat officiel publié</span>
        <h2>{election.nom}</h2>
        {report ? (
          winners.length > 0 ? (
            <p className="vt-result-winner">
              <span>{winners.length > 1 ? "Égalité en tête" : "Vainqueur"}</span>
              <strong>{winners.map((winner) => winner.libelle).join(" · ")}</strong>
              <small>{winners[0].voix} voix · {formatPercent(winners[0].pourcentage)} % des suffrages exprimés</small>
            </p>
          ) : (
            <p className="vt-result-winner"><span>Résultat</span><strong>Aucun suffrage exprimé</strong></p>
          )
        ) : (
          <p className="vt-result-loading">
            {error ? "Le détail n’a pas pu être chargé. Ouvrez le résultat pour réessayer." : "Chargement du résultat…"}
          </p>
        )}
      </div>
      <Link className="vt-result-open" to={`/resultats/${election.id}`} aria-label={`Voir le résultat officiel de ${election.nom}`}>
        Voir le résultat <span aria-hidden="true">↗</span>
      </Link>
    </li>
  );
}

export function ResultsList() {
  const [items, setItems] = useState<Published[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Published[]>("/vote/results")
      .then(setItems)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="vt-alert" role="alert">{error}</p>;
  if (!items) return <p className="vt-muted" role="status">Chargement des résultats publiés…</p>;

  return (
    <section className="vt-page-section">
      <div className="vt-page-heading">
        <span className="vt-kicker"><i /> Résultats certifiés</span>
        <h1>La voix du campus.</h1>
        <p className="vt-intro">
          Les résultats ci-dessous ont été dépouillés et publiés officiellement. Le vainqueur est indiqué pour chaque scrutin.
        </p>
      </div>

      <div className="vt-results-assurance">
        <span className="vt-assurance-seal" aria-hidden="true">✓</span>
        <div>
          <strong>Publication après clôture et validation</strong>
          <p>Aucun résultat ni aucune tendance ne sont affichés tant que le scrutin n’est pas officiellement publié.</p>
        </div>
        <span className="vt-assurance-count">{items.length.toString().padStart(2, "0")} <small>scrutins</small></span>
      </div>

      {items.length === 0 ? (
        <div className="vt-empty vt-empty-guided">
          <span className="vt-empty-symbol" aria-hidden="true">✳</span>
          <strong>Le prochain résultat n’est pas encore publié.</strong>
          <span>Les résultats apparaîtront ici après la clôture, le dépouillement et la validation du scrutin.</span>
          <Link className="vt-btn is-quiet" to="/">Retourner aux scrutins</Link>
        </div>
      ) : (
        <ul className="vt-result-list">
          {items.map((election) => (
            <PublishedResultCard key={election.id} election={election} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function ResultDetail() {
  const { id } = useParams();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<Report>(`/results/${id}`)
      .then((value) => { if (active) setReport(value); })
      .catch((e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [id]);

  if (error) {
    return (
      <>
        <p className="vt-alert" role="alert">{error}</p>
        <p><Link className="vt-back" to="/resultats">Retour aux résultats</Link></p>
      </>
    );
  }
  if (!report) return <p className="vt-muted" role="status">Chargement du résultat officiel…</p>;

  const max = Math.max(0, ...report.resultats.map((candidate) => candidate.voix));
  const winners = leaders(report);

  return (
    <section className="vt-page-section vt-result-detail">
      <Link className="vt-back" to="/resultats">← Tous les résultats</Link>
      <div className={`vt-winner-hero${report.egalite_en_tete ? " is-tied" : ""}`}>
        <div className="vt-winner-orbit" aria-hidden="true"><span>✦</span></div>
        <div className="vt-winner-copy">
          <span className="vt-kicker"><i /> Résultat officiel</span>
          <h1>{report.nom}</h1>
          {winners.length > 0 ? (
            <>
              <p className="vt-winner-label">{winners.length > 1 ? "Égalité en tête" : "Vainqueur du scrutin"}</p>
              <strong className="vt-winner-name">{winners.map((winner) => winner.libelle).join(" · ")}</strong>
              <span className="vt-winner-votes">{winners[0].voix} voix · {formatPercent(winners[0].pourcentage)} % des suffrages exprimés</span>
            </>
          ) : (
            <>
              <p className="vt-winner-label">Dépouillement terminé</p>
              <strong className="vt-winner-name">Aucun suffrage exprimé</strong>
              <span className="vt-winner-votes">Aucun candidat ne peut être déclaré vainqueur.</span>
            </>
          )}
        </div>
        <span className="vt-published-stamp">PUBLIÉ<br />OFFICIEL</span>
      </div>

      <div className="vt-result-section-heading">
        <div><span className="vt-kicker">Le scrutin en chiffres</span><h2>Participation &amp; suffrages</h2></div>
        <span className="vt-results-locked">Résultats publiés</span>
      </div>
      <ul className="vt-facts">
        <li><strong>{report.votants}</strong><span>personnes ont voté</span></li>
        <li><strong>{report.exprimes}</strong><span>suffrages exprimés</span></li>
        <li><strong>{report.blancs}</strong><span>votes blancs</span></li>
      </ul>

      {report.egalite_en_tete && (
        <p className="vt-notice">
          <strong>Égalité en tête.</strong>
          <span>La procédure de départage prévue par le règlement de l’établissement doit être appliquée.</span>
        </p>
      )}

      <div className="vt-result-section-heading vt-candidates-heading">
        <div><span className="vt-kicker">Résultats du dépouillement</span><h2>Classement des candidatures</h2></div>
        <span>{report.resultats.length} candidature{report.resultats.length === 1 ? "" : "s"}</span>
      </div>
      <ol className="vt-results">
        {report.resultats.map((candidate, index) => {
          const lead = max > 0 && candidate.voix === max;
          return (
            <li
              key={candidate.candidate_id}
              className={`vt-result-row${lead ? " is-lead" : ""}`}
              aria-label={`${candidate.libelle}, ${candidate.voix} voix, ${formatPercent(candidate.pourcentage)} pour cent`}
            >
              <span className="vt-result-rank">{String(index + 1).padStart(2, "0")}</span>
              <div className="vt-result-candidate">
                <div className="vt-result-head">
                  <span className="vt-result-name">
                    {candidate.libelle}
                    {lead && <span className="vt-tag">{winners.length > 1 ? "À égalité" : "Vainqueur"}</span>}
                  </span>
                  <span className="vt-result-count">{candidate.voix} voix</span>
                </div>
                <div
                  className="vt-track"
                  role="progressbar"
                  aria-label={`Suffrages pour ${candidate.libelle}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(100, candidate.pourcentage)}
                >
                  <div className="vt-fill" style={{ width: `${Math.min(100, candidate.pourcentage)}%` }} />
                </div>
              </div>
              <strong className="vt-result-percent">{formatPercent(candidate.pourcentage)}<small>%</small></strong>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
