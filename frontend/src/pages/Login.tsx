import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth";

type Mode = "etudiant" | "personnel";

export default function Login() {
  const { session, loginStudent, loginStaff } = useAuth();
  const [mode, setMode] = useState<Mode>("etudiant");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/" replace />;

  const switchMode = (next: Mode) => {
    setMode(next);
    setIdentifier("");
    setError("");
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "etudiant") await loginStudent(identifier.trim(), password);
      else await loginStaff(identifier.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="vt-app vt-login">
      <div className="vt-login-layout">
        <aside className="vt-login-story">
          <Link to="/login" className="vt-login-brand" aria-label="APEX VOTE accueil">
            <img className="vt-iai-logo" src="/iai-logo.png" alt="IAI-Cameroun" />
            <span><b>APEX</b> VOTE</span>
          </Link>
          <div className="vt-login-story-copy">
            <span className="vt-kicker"><i /> IAI-CAMEROUN · LE CAMPUS ENSEMBLE</span>
            <h1>Une voix.<br />Un avenir<br /><em>à construire.</em></h1>
            <p>Un espace de vote conçu pour écouter chaque étudiant et faire vivre la démocratie sur le campus.</p>
          </div>
          <div className="vt-login-seal" aria-hidden="true"><div><span>IAI</span><strong>V</strong><small>UNE VOIX<br />COMPTE</small></div></div>
          <div className="vt-login-story-foot">
            <span>APEX DIGITAL CAMPUS</span>
            <a href="/references/code-electoral-revise.pdf" target="_blank" rel="noreferrer">Code électoral révisé ↗</a>
            <span>YAOUNDÉ · CAMEROUN</span>
          </div>
        </aside>

        <main className="vt-login-panel">
          <div className="vt-login-card">
            <div className="vt-login-heading">
              <span className="vt-kicker">ACCÈS SÉCURISÉ</span>
              <h2>Ravi de vous retrouver.</h2>
              <p>{mode === "etudiant" ? "Connectez-vous pour participer aux scrutins ouverts." : "Accédez à votre espace de travail selon votre rôle."}</p>
            </div>

            <div className="vt-switch" role="group" aria-label="Type de compte">
              <button type="button" aria-pressed={mode === "etudiant"} onClick={() => switchMode("etudiant")}>
                <span aria-hidden="true">◎</span> Étudiant
              </button>
              <button type="button" aria-pressed={mode === "personnel"} onClick={() => switchMode("personnel")}>
                <span aria-hidden="true">⌘</span> Personnel
              </button>
            </div>

            <form className="vt-form" onSubmit={submit}>
              <div className="vt-field">
                <label htmlFor="vt-identifier">{mode === "etudiant" ? "Matricule étudiant" : "Adresse e-mail professionnelle"}</label>
                <input
                  id="vt-identifier"
                  className="vt-input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  type={mode === "etudiant" ? "text" : "email"}
                  autoComplete="username"
                  placeholder={mode === "etudiant" ? "Ex. 24IAI001" : "nom@iai-cameroun.cm"}
                  required
                />
              </div>
              <div className="vt-field">
                <label htmlFor="vt-password">Mot de passe</label>
                <div className="vt-pass">
                  <input
                    id="vt-password"
                    className="vt-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Votre mot de passe"
                    required
                  />
                  <button type="button" className="vt-text-btn" onClick={() => setShowPassword((v) => !v)}>
                    {showPassword ? "Masquer" : "Afficher"}
                  </button>
                </div>
              </div>
              {error && <p className="vt-alert" role="alert">{error}</p>}
              <button className="vt-btn is-large" disabled={busy}>
                {busy ? "Connexion en cours…" : "Accéder à mon espace"} <span aria-hidden="true">→</span>
              </button>
            </form>

            <div className="vt-login-help">
              <span className="vt-login-help-icon" aria-hidden="true">i</span>
              <p>
                {mode === "etudiant"
                  ? "Vos identifiants vous sont remis par l’administration. En cas de problème, rapprochez-vous de la scolarité."
                  : "Votre compte et vos permissions sont gérés par l’administrateur de la plateforme."}
              </p>
            </div>
            <div className="vt-login-security"><span aria-hidden="true">◈</span> Connexion protégée <i /> Session privée</div>
          </div>
        </main>
      </div>
    </div>
  );
}