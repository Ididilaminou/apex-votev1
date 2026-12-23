import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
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
      <div className="vt-login-card">
        <div>
          <p className="vt-login-brand"><b>Apex</b> Vote</p>
          <p className="vt-intro">Les élections de l'IAI-Cameroun</p>
        </div>

        <div className="vt-switch" role="group" aria-label="Type de compte">
          <button type="button" aria-pressed={mode === "etudiant"} onClick={() => switchMode("etudiant")}>
            Étudiant
          </button>
          <button type="button" aria-pressed={mode === "personnel"} onClick={() => switchMode("personnel")}>
            Personnel
          </button>
        </div>

        <form className="vt-form" onSubmit={submit}>
          <div className="vt-field">
            <label htmlFor="vt-identifier">{mode === "etudiant" ? "Matricule" : "Adresse e-mail"}</label>
            <input
              id="vt-identifier"
              className="vt-input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              type={mode === "etudiant" ? "text" : "email"}
              autoComplete="username"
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
                required
              />
              <button type="button" className="vt-text-btn" onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? "Masquer" : "Afficher"}
              </button>
            </div>
          </div>
          {error && <p className="vt-alert" role="alert">{error}</p>}
          <button className="vt-btn is-large" disabled={busy}>
            {busy ? "Connexion…" : "Se connecter"}
          </button>
        </form>

        <p className="vt-note">
          {mode === "etudiant"
            ? "Votre matricule et votre mot de passe vous sont remis par l'administration."
            : "Votre compte est créé par l'administrateur de la plateforme."}
        </p>
      </div>
    </div>
  );
}