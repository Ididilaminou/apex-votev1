import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { formatDateTime, formatRemaining, useNow } from "../utils";

type OpenElection = {
  id: string;
  nom: string;
  type: string;
  mode_vote: string;
  fermeture: string;
  a_vote: boolean;
};

export default function Elections() {
  const [items, setItems] = useState<OpenElection[] | null>(null);
  const [error, setError] = useState("");
  const now = useNow();

  useEffect(() => {
    api<OpenElection[]>("/vote/elections")
      .then(setItems)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="vt-alert" role="alert">{error}</p>;
  if (!items) return <p className="vt-muted">Chargement…</p>;

  return (
    <section>
      <h1>Scrutins ouverts</h1>
      <p className="vt-intro">Choisissez un scrutin pour accéder à votre bulletin.</p>

      {items.length === 0 ? (
        <div className="vt-empty">
          <strong>Aucun scrutin ouvert pour le moment.</strong>
          <span>Les élections apparaîtront ici dès leur ouverture.</span>
        </div>
      ) : (
        <ul className="vt-ticket-list">
          {items.map((e) => {
            const left = new Date(e.fermeture).getTime() - now;
            return (
              <li key={e.id} className={e.a_vote ? "vt-ticket is-done" : "vt-ticket"}>
                <div className="vt-ticket-stub">
                  {e.a_vote ? (
                    <>
                      <strong>Voté</strong>
                      <span>Merci !</span>
                    </>
                  ) : (
                    <>
                      <strong>{formatRemaining(left)}</strong>
                      <span>avant la clôture</span>
                    </>
                  )}
                </div>
                <div className="vt-ticket-body">
                  <h2>{e.nom}</h2>
                  <p>{e.mode_vote === "presentiel" ? "Vote sur place" : "Vote à distance"}</p>
                  <p className="vt-muted">Clôture : {formatDateTime(e.fermeture)}</p>
                  {e.a_vote ? (
                    <span className="vt-pill is-ok">Vote enregistré</span>
                  ) : left <= 0 ? (
                    <span className="vt-muted">Ce scrutin vient de fermer.</span>
                  ) : (
                    <Link className="vt-btn" to={`/vote/${e.id}`}>Accéder au bulletin</Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}