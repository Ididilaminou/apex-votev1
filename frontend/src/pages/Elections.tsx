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
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(1000);

  const refresh = async () => {
    setRefreshing(true);
    setError("");
    try {
      setItems(await api<OpenElection[]>("/vote/elections"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger les scrutins");
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => { void refresh(); }, []);

  if (!items && !error) return <p className="vt-muted" role="status">Préparation de votre espace électeur…</p>;

  const remaining = items?.filter((item) => !item.a_vote && new Date(item.fermeture).getTime() > now).length ?? 0;
  const completed = items?.filter((item) => item.a_vote).length ?? 0;

  return (
    <section className="vt-page-section">
      <div className="vt-student-hero">
        <div className="vt-student-hero-copy">
          <span className="vt-kicker"><i /> Espace électeur · IAI-Cameroun</span>
          <h1>Votre voix<br /><em>fait campus.</em></h1>
          <p>Consultez les scrutins auxquels vous êtes éligible, prenez connaissance des choix et votez en toute confidentialité.</p>
          <a className="vt-hero-scroll" href="#scrutins">Voir mes scrutins <span aria-hidden="true">↓</span></a>
        </div>
        <div className="vt-student-hero-mark" aria-hidden="true">
          <div className="vt-mark-ring vt-mark-ring-outer" />
          <div className="vt-mark-ring vt-mark-ring-inner" />
          <span>V</span>
          <i className="vt-mark-star">✳</i>
          <small>1 ÉTUDIANT<br />1 VOIX</small>
        </div>
        <div className="vt-student-hero-foot"><span>LE CAMPUS SE DÉCIDE ENSEMBLE</span><span>01 — 03</span></div>
      </div>

      <div className="vt-election-overview">
        <div>
          <span className="vt-kicker">Votre participation</span>
          <strong>{remaining.toString().padStart(2, "0")} <small>scrutin{remaining === 1 ? "" : "s"} à votre disposition</small></strong>
        </div>
        <div className="vt-overview-divider" />
        <div>
          <span className="vt-kicker">Déjà enregistré</span>
          <strong>{completed.toString().padStart(2, "0")} <small>vote{completed === 1 ? "" : "s"} confirmé{completed === 1 ? "" : "s"}</small></strong>
        </div>
        <Link to="/resultats">Découvrir les résultats publiés <span aria-hidden="true">↗</span></Link>
      </div>

      <div className="vt-section-title" id="scrutins">
        <div>
          <span className="vt-kicker">À vous de jouer</span>
          <h2>Les scrutins ouverts</h2>
          <p>Votre bulletin est strictement confidentiel. Vous ne pourrez voter qu’une fois par scrutin.</p>
        </div>
        <button className="vt-refresh" type="button" onClick={() => void refresh()} disabled={refreshing}>
          <span aria-hidden="true">↻</span> {refreshing ? "Actualisation…" : "Actualiser"}
        </button>
      </div>

      {error && <p className="vt-alert" role="alert">{error}</p>}

      {!items && error ? (
        <div className="vt-empty vt-empty-guided">
          <span className="vt-empty-symbol" aria-hidden="true">!</span>
          <strong>Vos scrutins n’ont pas pu être chargés.</strong>
          <span>Vérifiez votre connexion puis réessayez. Aucun vote ne sera envoyé par cette actualisation.</span>
          <button className="vt-btn is-quiet" type="button" onClick={() => void refresh()} disabled={refreshing}>
            {refreshing ? "Connexion…" : "Réessayer"}
          </button>
        </div>
      ) : !items?.length ? (
        <div className="vt-empty vt-empty-guided">
          <span className="vt-empty-symbol" aria-hidden="true">✳</span>
          <strong>Aucun scrutin ne réclame votre vote pour le moment.</strong>
          <span>Les scrutins apparaîtront ici dès leur ouverture. Vous n’avez aucune démarche à effectuer en attendant.</span>
          <Link className="vt-btn is-quiet" to="/resultats">Consulter les résultats déjà publiés</Link>
        </div>
      ) : (
        <ul className="vt-ticket-list">
          {items.map((election, index) => {
            const left = new Date(election.fermeture).getTime() - now;
            const canVote = !election.a_vote && left > 0;
            return (
              <li
                key={election.id}
                className={`vt-ticket${election.a_vote ? " is-done" : ""}${canVote ? " is-open" : ""}`}
                style={{ animationDelay: `${index * 90}ms` }}
              >
                <div className="vt-ticket-stub">
                  <span className="vt-ticket-index">{String(index + 1).padStart(2, "0")} / 0{items.length}</span>
                  {election.a_vote ? (
                    <>
                      <strong>Confirmé</strong>
                      <span>Votre voix compte</span>
                    </>
                  ) : (
                    <>
                      <strong>{formatRemaining(left)}</strong>
                      <span>avant la clôture</span>
                    </>
                  )}
                  {canVote && <span className="vt-ticket-live"><i /> SCRUTIN EN COURS</span>}
                </div>
                <div className="vt-ticket-body">
                  <div className="vt-ticket-topline">
                    <span className="vt-election-type">{election.type === "liste" ? "Élection sur listes" : election.type === "individuel" ? "Élection individuelle" : "Consultation"}</span>
                    <span className={`vt-mode-label${election.mode_vote === "presentiel" ? " is-presential" : ""}`}>
                      {election.mode_vote === "presentiel" ? "Présentiel" : "À distance"}
                    </span>
                  </div>
                  <h2>{election.nom}</h2>
                  <p className="vt-ticket-date">Clôture le {formatDateTime(election.fermeture)}</p>
                  <div className="vt-ticket-action">
                    {election.a_vote ? (
                      <span className="vt-pill is-ok"><i aria-hidden="true">✓</i> Vote enregistré — merci pour votre participation</span>
                    ) : canVote ? (
                      <Link className="vt-btn" to={`/vote/${election.id}`}>Découvrir le bulletin <span aria-hidden="true">→</span></Link>
                    ) : (
                      <span className="vt-muted">Ce scrutin vient de fermer.</span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
