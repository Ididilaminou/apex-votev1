import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function Login() {
  const { session, loginStudent, loginStaff } = useAuth();
  const [mode, setMode] = useState<"etudiant" | "personnel">("etudiant");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/" replace />;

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
    <main className="page narrow">
      <div className="card">
        <h1 className="logo">APEX VOTE</h1>
        <p className="muted">Plateforme électorale de l'IAI-Cameroun</p>

        <div className="tabs">
          <button className={mode === "etudiant" ? "tab active" : "tab"} onClick={() => setMode("etudiant")} type="button">
            Étudiant
          </button>
          <button className={mode === "personnel" ? "tab active" : "tab"} onClick={() => setMode("personnel")} type="button">
            Personnel
          </button>
        </div>

        <form onSubmit={submit}>
          <label>
            {mode === "etudiant" ? "Matricule" : "Adresse e-mail"}
            <input
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              type={mode === "etudiant" ? "text" : "email"}
              autoComplete="username"
              required
            />
          </label>
          <label>
            Mot de passe
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          {error && <p className="alert">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
        </form>
      </div>
    </main>
  );
}