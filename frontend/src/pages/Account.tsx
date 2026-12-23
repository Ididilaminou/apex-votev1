import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";

type AccountProfile = {
  id: string;
  role: string;
  nom: string;
  prenom: string | null;
  email: string | null;
  telephone: string | null;
  matricule: string | null;
  classe: string | null;
  filiere: string | null;
  committee_id: string | null;
  permission: string | null;
};

type AccountSettingsProps = {
  student: boolean;
  onSaved: (profile: AccountProfile) => void;
};

const roleLabels: Record<string, string> = {
  admin: "Administrateur",
  comite: "Membre de comité",
  auditeur: "Auditeur",
  etudiant: "Étudiant",
};

export function AccountSettings({ student, onSaved }: AccountSettingsProps) {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    try {
      setProfile(await api<AccountProfile>("/account/me"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger votre compte");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile) return;
    const formElement = event.currentTarget;
    setError("");
    setNotice("");
    const form = new FormData(formElement);
    const newPassword = String(form.get("new_password") ?? "");
    const confirmation = String(form.get("password_confirmation") ?? "");
    if (newPassword && newPassword !== confirmation) {
      setError("La confirmation du nouveau mot de passe ne correspond pas.");
      return;
    }

    const body: {
      nom: string;
      email: string | null;
      prenom?: string;
      telephone?: string | null;
      current_password?: string;
      new_password?: string;
    } = {
      nom: String(form.get("nom") ?? "").trim(),
      email: String(form.get("email") ?? "").trim() || null,
    };
    if (student) {
      body.prenom = String(form.get("prenom") ?? "").trim();
      body.telephone = String(form.get("telephone") ?? "").trim() || null;
    }
    if (newPassword) {
      body.current_password = String(form.get("current_password") ?? "");
      body.new_password = newPassword;
    }

    setBusy(true);
    try {
      const updated = await api<AccountProfile>("/account/me", { method: "PATCH", body });
      setProfile(updated);
      onSaved(updated);
      setNotice("Vos informations ont été enregistrées.");
      formElement.reset();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  };

  const contentClass = student ? "vt-account-card" : "operations-account";
  if (loading) {
    return <section className={contentClass}><p className="account-state">Chargement de vos informations…</p></section>;
  }
  if (!profile) {
    return <section className={contentClass}><p className="account-state is-error" role="alert">{error}</p><button className="operations-secondary" type="button" onClick={()=>void load()}>Réessayer</button></section>;
  }

  return (
    <section className={contentClass}>
      <header className="account-heading">
        <div>
          <span className="operations-eyebrow">Informations personnelles</span>
          <h2>Mon compte</h2>
          <p>Gardez vos coordonnées à jour et choisissez un mot de passe que vous seul connaissez.</p>
        </div>
        <div className="account-role"><span>Votre espace</span><strong>{roleLabels[profile.role] ?? profile.role}</strong></div>
      </header>

      <form
        className="account-form"
        key={`${profile.id}-${profile.nom}-${profile.prenom ?? ""}-${profile.email ?? ""}-${profile.telephone ?? ""}`}
        onSubmit={submit}
      >
        {student && profile.matricule && (
          <label>Matricule<input value={profile.matricule} readOnly /></label>
        )}
        <label>Nom<input name="nom" required minLength={2} maxLength={150} defaultValue={profile.nom} /></label>
        {student && <label>Prénom<input name="prenom" required minLength={2} maxLength={100} defaultValue={profile.prenom ?? ""} /></label>}
        <label>Adresse e-mail<input name="email" type="email" required={!student} defaultValue={profile.email ?? ""} /></label>
        {student && <label>Téléphone<input name="telephone" type="tel" maxLength={30} defaultValue={profile.telephone ?? ""} /></label>}
        {student ? (
          <div className="account-readonly">
            <span>Classe et filière</span>
            <strong>{[profile.classe, profile.filiere].filter(Boolean).join(" · ") || "Non renseignées"}</strong>
            <small>Ces données sont gérées par la scolarité.</small>
          </div>
        ) : (
          <div className="account-readonly">
            <span>Rôle et responsabilités</span>
            <strong>{profile.permission?.replaceAll("_", " ") ?? roleLabels[profile.role]}</strong>
            {profile.committee_id && <small>Votre compte est rattaché à une commission.</small>}
            <small>Le rôle, la responsabilité et le rattachement sont gérés par l’administration.</small>
          </div>
        )}

        <fieldset className="account-password">
          <legend>Changer de mot de passe <span>Facultatif</span></legend>
          <label>Mot de passe actuel<input name="current_password" type="password" autoComplete="current-password" /></label>
          <label>Nouveau mot de passe<input name="new_password" type="password" minLength={student ? 12 : 10} maxLength={128} autoComplete="new-password" /></label>
          <label>Confirmer le nouveau mot de passe<input name="password_confirmation" type="password" minLength={student ? 12 : 10} maxLength={128} autoComplete="new-password" /></label>
          <small>Le mot de passe actuel sera vérifié avant tout changement.</small>
        </fieldset>

        {error && <p className="account-feedback is-error" role="alert">{error}</p>}
        {notice && <p className="account-feedback is-success" role="status">{notice}</p>}
        <div className="account-actions"><button className={student ? "vt-btn" : "operations-primary"} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer mes informations"}</button></div>
      </form>
    </section>
  );
}

export default function StudentAccount({onSaved}:{onSaved:(profile:AccountProfile)=>void}) {
  return (
    <div className="vt-page-section">
      <AccountSettings student onSaved={onSaved} />
    </div>
  );
}
