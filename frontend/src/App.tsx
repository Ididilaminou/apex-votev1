import { Link, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Login from "./pages/Login";
import Elections from "./pages/Elections";
import Ballot from "./pages/Ballot";
import { ResultDetail, ResultsList } from "./pages/Results";
import StaffDashboard from "./pages/StaffDashboard";

function StaffLayout() {
  const { session } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  if (session.role === "etudiant") return <Navigate to="/" replace />;
  return <StaffDashboard />;
}

function StudentLayout() {
  const { session, logout } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "etudiant") return <Navigate to="/administration" replace />;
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
  const { session } = useAuth();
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
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
  );
}