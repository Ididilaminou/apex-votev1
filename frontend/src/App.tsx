import { Link, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Login from "./pages/Login";
import Elections from "./pages/Elections";
import Ballot from "./pages/Ballot";
import { ResultDetail, ResultsList } from "./pages/Results";

function StaffNotice() {
  const { logout } = useAuth();
  return (
    <main className="page narrow">
      <div className="card">
        <h2>Espace du personnel</h2>
        <p>
          L'interface d'administration et des comités arrive prochainement. En attendant, utilisez la
          documentation de l'API : <a href="http://127.0.0.1:8000/docs">http://127.0.0.1:8000/docs</a>
        </p>
        <button className="btn secondary" onClick={logout}>Déconnexion</button>
      </div>
    </main>
  );
}

function StudentLayout() {
  const { session, logout } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "etudiant") return <StaffNotice />;
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">APEX VOTE</Link>
        <nav>
          <Link to="/">Scrutins</Link>
          <Link to="/resultats">Résultats</Link>
        </nav>
        <div className="user">
          <span>{session.prenom} {session.nom}</span>
          <button className="link" onClick={logout}>Déconnexion</button>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<StudentLayout />}>
        <Route path="/" element={<Elections />} />
        <Route path="/vote/:id" element={<Ballot />} />
        <Route path="/resultats" element={<ResultsList />} />
        <Route path="/resultats/:id" element={<ResultDetail />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}