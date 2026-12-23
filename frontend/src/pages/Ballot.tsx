import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import Dialog from "../components/Dialog";
import InkStamp from "../components/InkStamp";
import { assetUrl } from "../utils";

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

const imageOf = (c: Choice) => assetUrl(c.affiche_url ?? c.photo_url);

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
  const [presence, setPresence] = useState<{ requis: boolean; autorise: boolean; expire: string | null } | null>(null);
  const [ticket, setTicket] = useState<{ code: string; qr_png_base64: string; expire: string } | null>(null);

  const closeDetail = useCallback(() => setDetail(null), []);
  const closeConfirm = useCallback(() => {
    if (!busy) setConfirming(false);
  }, [busy]);

  useEffect(() => {
    api<BallotData>(`/vote/elections/${id}/ballot`)
      .then(setBallot)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (!id || ballot?.mode_vote !== "presentiel") return;
    let stop = false;
    const pull = () => {
      api<{ requis: boolean; autorise: boolean; expire: string | null }>(`/vote/elections/${id}/presence`)
        .then((p) => { if (!stop) setPresence(p); })
        .catch(() => undefined);
    };
    pull();
    const timer = window.setInterval(pull, 3000);
    return () => { stop = true; window.clearInterval(timer); };
  }, [id, ballot?.mode_vote]);

  const askTicket = async () => {
    setError("");
    try {
      setTicket(await api<{ code: string; qr_png_base64: string; expire: string }>(`/vote/elections/${id}/presence/ticket`, { method: "POST" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Code indisponible");
    }
  };

  if (done) {
    return (
      <section className="vt-done">
        <InkStamp className="vt-stamp" />
        <h1>Vote enregistré</h1>
        <p className="vt-intro">
          Merci d'avoir voté. Votre vote est conservé séparément de votre identité.
        </p>
        <Link className="vt-btn" to="/">Retour aux scrutins</Link>
      </section>
    );
  }

  if (!ballot) {
    return error ? (
      <>
        <p className="vt-alert" role="alert">{error}</p>
        <p><Link className="vt-back" to="/">Retour aux scrutins</Link></p>
      </>
    ) : (
      <p className="vt-muted">Chargement…</p>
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
  const names = chosen.map((c) => c.libelle).join(", ");
  const hasChoice = blank || selected.length > 0;
  const summary = blank
    ? "Vote blanc"
    : chosen.length === 0
      ? "Aucun choix pour le moment"
      : ballot.max_choix > 1
        ? `${chosen.length} sur ${ballot.max_choix} choix : ${names}`
        : `Votre choix : ${names}`;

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

  const remote = ballot.mode_vote === "distance";
  const waitingPresence = !remote && !presence?.autorise;

  return (
    <section>
      <Link className="vt-back" to="/">Retour aux scrutins</Link>
      <h1>{ballot.nom}</h1>

      <div className={remote ? "vt-notice is-remote" : "vt-notice"}>
        <strong>{remote ? "Vote à distance" : "Vote sur place"}</strong>
        <span>
          {remote
            ? "Vous pouvez voter depuis votre espace pendant la période d'ouverture."
            : "Utilisez ce bulletin uniquement dans les conditions fixées par le bureau de vote."}
        </span>
      </div>

      {waitingPresence && (
        <div className="vt-presence">
          <strong>Présence à confirmer</strong>
          <p>Montrez ce code à un agent du bureau de vote. Il ne contient pas votre bulletin et expire en 90 secondes.</p>
          <button type="button" className="vt-btn" onClick={askTicket}>Afficher mon code</button>
          {ticket && (
            <div className="vt-presence-code">
              <img src={`data:image/png;base64,${ticket.qr_png_base64}`} alt="" />
              <b>{ticket.code}</b>
            </div>
          )}
        </div>
      )}
      {!remote && presence?.autorise && (
        <p className="vt-notice is-remote"><strong>Présence confirmée</strong><span>Vous pouvez valider votre bulletin.</span></p>
      )}

      <p className="vt-intro">
        {ballot.max_choix === 1
          ? "Touchez une affiche pour lire le programme, puis choisissez."
          : `Touchez une affiche pour lire le programme. Vous pouvez choisir jusqu'à ${ballot.max_choix} options.`}
      </p>
      {error && <p className="vt-alert" role="alert">{error}</p>}

      <ul className="vt-posters">
        {ballot.choix.map((c) => {
          const img = imageOf(c);
          const isSel = selected.includes(c.id);
          return (
            <li key={c.id} className={isSel ? "vt-poster is-selected" : "vt-poster"}>
              <button
                type="button"
                className="vt-poster-frame"
                onClick={() => setDetail(c)}
                aria-label={`Lire le programme de ${c.libelle}`}
              >
                {img ? (
                  <img src={img} alt={`Affiche de ${c.libelle}`} loading="lazy" />
                ) : (
                  <span className="vt-poster-fallback">{c.libelle}</span>
                )}
                {isSel && (
                  <span className="vt-stamp-layer">
                    <InkStamp className="vt-stamp" />
                  </span>
                )}
              </button>
              <div>
                <h3>{c.libelle}</h3>
                {c.slogan && <p className="vt-muted">{c.slogan}</p>}
              </div>
              <div className="vt-poster-actions">
                <button type="button" className="vt-text-btn" onClick={() => setDetail(c)}>
                  Programme
                </button>
                <button
                  type="button"
                  className={isSel ? "vt-btn is-chosen" : "vt-btn"}
                  aria-pressed={isSel}
                  onClick={() => toggle(c.id)}
                >
                  {isSel ? "Choisi" : "Choisir"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {ballot.vote_blanc && (
        <button
          type="button"
          className={blank ? "vt-blank is-selected" : "vt-blank"}
          aria-pressed={blank}
          onClick={() => {
            setBlank(true);
            setSelected([]);
          }}
        >
          <strong>{blank ? "Vote blanc choisi" : "Voter blanc"}</strong>
          <span>Aucun choix ne sera enregistré pour ce scrutin.</span>
        </button>
      )}

      <div className="vt-actionbar">
        <div className="vt-actionbar-inner">
          <p className="vt-actionbar-text" aria-live="polite">{summary}</p>
          <button type="button" className="vt-btn is-large" disabled={!hasChoice || waitingPresence} onClick={() => setConfirming(true)}>
            Valider mon choix
          </button>
        </div>
      </div>

      {detail && (
        <Dialog title={detail.libelle} onClose={closeDetail}>
          <h2>{detail.libelle}</h2>
          {imageOf(detail) && (
            <img className="vt-dialog-image" src={imageOf(detail)!} alt={`Affiche de ${detail.libelle}`} />
          )}
          {detail.slogan && <p className="vt-slogan">{detail.slogan}</p>}
          {detail.candidat_nom && (
            <p>Candidat à la présidence : <strong>{detail.candidat_nom}</strong></p>
          )}
          {detail.programme ? (
            <p className="vt-prewrap">{detail.programme}</p>
          ) : (
            <p className="vt-muted">Aucun programme n'a été renseigné.</p>
          )}
          <div className="vt-dialog-actions">
            <button type="button" className="vt-btn is-quiet" onClick={closeDetail}>Fermer</button>
            <button
              type="button"
              className="vt-btn"
              onClick={() => {
                toggle(detail.id);
                closeDetail();
              }}
            >
              {selected.includes(detail.id) && ballot.max_choix > 1 ? "Retirer ce choix" : "Choisir"}
            </button>
          </div>
        </Dialog>
      )}

      {confirming && (
        <Dialog title="Confirmer votre vote" onClose={closeConfirm}>
          <h2>Confirmer votre vote</h2>
          {!blank && (
            <div className="vt-thumbs">
              {chosen.map((c) => {
                const src = imageOf(c);
                return src ? <img key={c.id} src={src} alt="" /> : null;
              })}
            </div>
          )}
          <p>
            {blank ? (
              "Vous allez voter blanc."
            ) : (
              <>Vous allez voter pour <strong>{names}</strong>.</>
            )}
          </p>
          <p className="vt-muted">Une fois confirmé, votre choix ne peut plus être modifié.</p>
          <div className="vt-dialog-actions">
            <button type="button" className="vt-btn is-quiet" disabled={busy} onClick={closeConfirm}>
              Modifier mon choix
            </button>
            <button type="button" className="vt-btn" disabled={busy} onClick={submit}>
              {busy ? "Enregistrement…" : "Confirmer mon vote"}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}