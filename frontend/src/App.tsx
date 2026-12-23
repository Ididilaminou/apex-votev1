import { Link, Navigate, NavLink, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Login from "./pages/Login";
import Elections from "./pages/Elections";
import StudentAccount from "./pages/Account";
import Ballot from "./pages/Ballot";
import { ResultDetail, ResultsList } from "./pages/Results";
import StaffDashboard from "./pages/StaffDashboard";

function StaffLayout() {
  const { session } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  if (session.role === "etudiant") return <Navigate to="/" replace />;
  return <StaffDashboard />;
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? "vt-nav-link is-active" : "vt-nav-link";

function StudentLayout() {
  const { session, logout } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "etudiant") return <Navigate to="/administration" replace />;
  return (
    <div className="vt-app">
      <header className="vt-header">
        <div className="vt-header-inner">
          <Link to="/" className="vt-brand" aria-label="Apex Vote, accueil">
            <img className="vt-iai-logo" src="/iai-logo.png" alt="IAI-Cameroun" />
            <b>Apex</b> Vote<i aria-hidden="true" />
          </Link>
          <nav className="vt-nav" aria-label="Navigation principale">
            <NavLink to="/" end className={navClass}>Scrutins</NavLink>
            <NavLink to="/resultats" className={navClass}>Résultats</NavLink>
            <NavLink to="/compte" className={navClass}>Mon compte</NavLink>
            <a className="vt-nav-link vt-code-link" href="/references/code-electoral-revise.pdf" target="_blank" rel="noreferrer">Code électoral ↗</a>
          </nav>
          <div className="vt-user">
            <span>{session.prenom} {session.nom}</span>
            <button className="vt-text-btn" onClick={logout} type="button">Se déconnecter</button>
          </div>
        </div>
      </header>
      <main className="vt-main">
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  const { session, updateIdentity } = useAuth();
  const isStaff = Boolean(session && session.role !== "etudiant");

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {isStaff ? (
        <>
          <Route path="/administration/*" element={<StaffLayout />} />
          <Route path="*" element={<Navigate to="/administration" replace />} />
        </>
      ) : (
        <>
          <Route element={<StudentLayout />}>
            <Route path="/" element={<Elections />} />
            <Route path="/vote/:id" element={<Ballot />} />
            <Route path="/resultats" element={<ResultsList />} />
            <Route path="/resultats/:id" element={<ResultDetail />} />
            <Route path="/compte" element={<StudentAccount onSaved={profile=>updateIdentity(profile.nom,profile.prenom)} />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
  );
}