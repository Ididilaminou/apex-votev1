import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

type Choice = {
  id: string;
  libelle: string;
  candidat_nom: string | null;
  slogan: string | null;
  programme: string | null;
  photo_url: string | null;
  affiche_url: string | null;
  numero: number | null;
};

type BallotData = {
  election_id: string;
  nom: string;
  mode_vote: "presentiel" | "distance";
  max_choix: number;
  vote_blanc: boolean;
  choix: Choice[];
};

export default function Ballot() {
  const { id } = useParams();
  const [ballot, setBallot] = useState<BallotData | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [blank, setBlank] = useState(false);
  const [detail, setDetail] = useState<Choice | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api<BallotData>(`/vote/elections/${id}/ballot`)
      .then(setBallot)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  if (done) {
    return (
      <div className="card narrow center">
        <h1>Merci !</h1>
        <p>Votre vote a bien été enregistré. Il reste secret.</p>
        <Link className="btn" to="/">Retour aux scrutins</Link>
      </div>
    );
  }
  if (!ballot) {
    return error ? (
      <>
        <p className="alert">{error}</p>
        <Link to="/">← Retour</Link>
      </>
    ) : (
      <p className="muted">Chargement…</p>
    );
  }

  const toggle = (choiceId: string) => {
    setBlank(false);
    setSelected((cur) => {
      if (ballot.max_choix === 1) return [choiceId];
      if (cur.includes(choiceId)) return cur.filter((c) => c !== choiceId);
      return cur.length < ballot.max_choix ? [...cur, choiceId] : cur;
    });
  };

  const chosen = ballot.choix.filter((c) => selected.includes(c.id));
  const hasChoice = blank || selected.length > 0;

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await api(`/vote/elections/${id}`, {
        method: "POST",
        body: { candidate_ids: blank ? [] : selected, blank },
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Link to="/">← Retour</Link>
      <h1>{ballot.nom}</h1>
      <div className="vote-mode-notice">
        <strong>{ballot.mode_vote === "presentiel" ? "Vote présentiel" : "Vote à distance"}</strong>
        <span>
          {ballot.mode_vote === "presentiel"
            ? "Utilisez ce bulletin uniquement dans les conditions organisées par le bureau de vote."
            : "Vous pouvez émettre votre choix depuis votre espace étudiant pendant la période d’ouverture."}
        </span>
      </div>
      <p className="muted">
        {ballot.max_choix === 1
          ? "Choisissez un seul choix, puis validez."
          : `Choisissez jusqu'à ${ballot.max_choix} choix, puis validez.`}
      </p>
      {error && <p className="alert">{error}</p>}

      <div className="grid posters">
        {ballot.choix.map((c) => {
          const img = c.affiche_url ?? c.photo_url;
          const isSel = selected.includes(c.id);
          return (
            <article key={c.id} className={isSel ? "poster selected" : "poster"}>
              <button className="poster-img" onClick={() => setDetail(c)} type="button" aria-label={`Détails de ${c.libelle}`}>
                {img ? <img src={img.startsWith("/uploads") ? `http://${window.location.hostname}:8000${img}` : img} alt={`Affiche ${c.libelle}`} /> : <span>{c.libelle}</span>}
              </button>
              <h3>{c.libelle}</h3>
              <div className="row">
                <button className="btn secondary" onClick={() => setDetail(c)} type="button">Détails</button>
                <button className="btn" onClick={() => toggle(c.id)} type="button">
                  {isSel ? "Choisi ✓" : "Choisir"}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {ballot.vote_blanc && (
        <button
          className={blank ? "btn secondary active" : "btn secondary"}
          onClick={() => { setBlank(true); setSelected([]); }}
          type="button"
        >
          {blank ? "Vote blanc sélectionné ✓" : "Voter blanc"}
        </button>
      )}

      <div className="sticky-bar">
        <button className="btn" disabled={!hasChoice} onClick={() => setConfirming(true)} type="button">
          Valider mon choix
        </button>
      </div>

      {detail && (
        <div className="overlay" onClick={() => setDetail(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{detail.libelle}</h2>
            {(detail.affiche_url ?? detail.photo_url) && (
              <img className="modal-img" src={((detail.affiche_url ?? detail.photo_url)!.startsWith("/uploads") ? `http://${window.location.hostname}:8000${detail.affiche_url ?? detail.photo_url}` : (detail.affiche_url ?? detail.photo_url)!)} alt={detail.libelle} />
            )}
            {detail.slogan && <p><strong>« {detail.slogan} »</strong></p>}
            {detail.candidat_nom && <p>Candidat à la présidence : {detail.candidat_nom}</p>}
            {detail.programme && <p className="prewrap">{detail.programme}</p>}
            <div className="row">
              <button className="btn secondary" onClick={() => setDetail(null)} type="button">Fermer</button>
              <button className="btn" onClick={() => { toggle(detail.id); setDetail(null); }} type="button">
                Choisir
              </button>
            </div>
          </div>
        </div>
      )}

      {confirming && (
        <div className="overlay">
          <div className="modal">
            <h2>Confirmer votre vote</h2>
            <p>
              {blank
                ? "Vous allez voter blanc."
                : `Vous allez voter pour : ${chosen.map((c) => c.libelle).join(", ")}.`}
            </p>
            <p className="muted">Ce choix est définitif et ne pourra plus être modifié.</p>
            <div className="row">
              <button className="btn secondary" disabled={busy} onClick={() => setConfirming(false)} type="button">
                Modifier
              </button>
              <button className="btn" disabled={busy} onClick={submit} type="button">
                {busy ? "Envoi…" : "Confirmer définitivement"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}