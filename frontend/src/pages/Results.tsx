import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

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

  if (error) return <p className="alert">{error}</p>;
  if (!items) return <p className="muted">Chargement…</p>;
  return (
    <>
      <h1>Résultats publiés</h1>
      {items.length === 0 && <p className="muted">Aucun résultat publié pour le moment.</p>}
      <div className="grid">
        {items.map((e) => (
          <article key={e.id} className="card">
            <h2>{e.nom}</h2>
            <Link className="btn" to={`/resultats/${e.id}`}>Voir les résultats</Link>
          </article>
        ))}
      </div>
    </>
  );
}

export function ResultDetail() {
  const { id } = useParams();
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Report>(`/results/${id}`).then(setR).catch((e: Error) => setError(e.message));
  }, [id]);

  if (error) return <p className="alert">{error}</p>;
  if (!r) return <p className="muted">Chargement…</p>;

  return (
    <>
      <Link to="/resultats">← Retour</Link>
      <h1>{r.nom}</h1>
      <p className="muted">
        {r.votants} votants · {r.exprimes} suffrages exprimés · {r.blancs} blancs
      </p>
      {r.egalite_en_tete && <p className="alert">Égalité en tête : la procédure de départage s'applique.</p>}
      <div className="card">
        {r.resultats.map((x) => (
          <div key={x.candidate_id} className="bar-row">
            <div className="bar-label">
              <strong>{x.libelle}</strong>
              <span>{x.voix} voix · {x.pourcentage} %</span>
            </div>
            <div className="bar"><div className="bar-fill" style={{ width: `${x.pourcentage}%` }} /></div>
          </div>
        ))}
      </div>
    </>
  );
}