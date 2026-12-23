import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { formatPercent } from "../utils";

type Published = { id: string; nom: string };
type Report = {
  nom: string;
  votants: number;
  blancs: number;
  exprimes: number;
  resultats: { candidate_id: string; libelle: string; voix: number; pourcentage: number }[];
  egalite_en_tete: boolean;
};

export function ResultsList() {
  const [items, setItems] = useState<Published[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Published[]>("/vote/results").then(setItems).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="vt-alert" role="alert">{error}</p>;
  if (!items) return <p className="vt-muted">Chargement…</p>;

  return (
    <section>
      <h1>Résultats publiés</h1>
      <p className="vt-intro">Les résultats sont visibles après leur validation officielle.</p>
      {items.length === 0 ? (
        <div className="vt-empty">
          <strong>Aucun résultat publié pour le moment.</strong>
          <span>Ils apparaîtront ici après la clôture et la validation du scrutin.</span>
        </div>
      ) : (
        <ul className="vt-result-list">
          {items.map((e) => (
            <li key={e.id}>
              <Link to={`/resultats/${e.id}`}>{e.nom}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ResultDetail() {
  const { id } = useParams();
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Report>(`/results/${id}`).then(setR).catch((e: Error) => setError(e.message));
  }, [id]);

  if (error) {
    return (
      <>
        <p className="vt-alert" role="alert">{error}</p>
        <p><Link className="vt-back" to="/resultats">Retour aux résultats</Link></p>
      </>
    );
  }
  if (!r) return <p className="vt-muted">Chargement…</p>;

  const max = Math.max(0, ...r.resultats.map((x) => x.voix));

  return (
    <section>
      <Link className="vt-back" to="/resultats">Retour aux résultats</Link>
      <h1>{r.nom}</h1>

      <ul className="vt-facts">
        <li><strong>{r.votants}</strong><span>votants</span></li>
        <li><strong>{r.exprimes}</strong><span>suffrages exprimés</span></li>
        <li><strong>{r.blancs}</strong><span>votes blancs</span></li>
      </ul>

      {r.egalite_en_tete && (
        <p className="vt-notice">
          <strong>Égalité en tête.</strong>
          <span>La procédure de départage prévue par le règlement s'applique.</span>
        </p>
      )}

      <ul className="vt-results">
        {r.resultats.map((x) => {
          const lead = max > 0 && x.voix === max;
          return (
            <li key={x.candidate_id} className={lead ? "vt-result-row is-lead" : "vt-result-row"}>
              <div className="vt-result-head">
                <span className="vt-result-name">
                  {x.libelle}
                  {lead && <span className="vt-tag">En tête</span>}
                </span>
                <span className="vt-result-count">
                  {x.voix} voix, {formatPercent(x.pourcentage)} %
                </span>
              </div>
              <div className="vt-track" aria-hidden="true">
                <div className="vt-fill" style={{ width: `${Math.min(100, x.pourcentage)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}