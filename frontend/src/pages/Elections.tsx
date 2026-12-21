import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

type OpenElection = {
  id: string;
  nom: string;
  type: string;
  mode_vote: string;
  fermeture: string;
  a_vote: boolean;
};

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { timeZone: "Africa/Douala", dateStyle: "medium", timeStyle: "short" });

export default function Elections() {
  const [items, setItems] = useState<OpenElection[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<OpenElection[]>("/vote/elections")
      .then(setItems)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="alert">{error}</p>;
  if (!items) return <p className="muted">Chargement…</p>;

  return (
    <>
      <h1>Scrutins ouverts</h1>
      {items.length === 0 && <p className="muted">Aucun scrutin ouvert pour le moment.</p>}
      <div className="grid">
        {items.map((e) => (
          <article key={e.id} className="card">
            <h2>{e.nom}</h2>
            <p className="muted">
              {e.mode_vote === "presentiel" ? "Vote sur place" : "Vote à distance"} · clôture le {fmt(e.fermeture)}
            </p>
            {e.a_vote ? (
              <span className="badge ok">Vote enregistré ✓</span>
            ) : (
              <Link className="btn" to={`/vote/${e.id}`}>Voter</Link>
            )}
          </article>
        ))}
      </div>
    </>
  );
}