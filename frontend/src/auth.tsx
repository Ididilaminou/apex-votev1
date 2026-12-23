import {
    createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode,
  } from "react";
  import { ApiError, api, loadSession, saveSession, setUnauthorizedHandler, type Session } from "./api";
  
  type TokenResponse = {
    access_token: string;
    role: string;
    nom: string;
    prenom: string | null;
    committee_id?: string | null;
    permission?: string | null;
  };
  
  type AuthCtx = {
    session: Session | null;
    loginStudent: (matricule: string, password: string) => Promise<void>;
    loginStaff: (email: string, password: string) => Promise<void>;
    updateIdentity: (nom: string, prenom: string | null) => void;
    logout: () => void;
  };
  
  const Ctx = createContext<AuthCtx | null>(null);
  
  export function AuthProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<Session | null>(loadSession);
  
    const logout = useCallback(() => {
      saveSession(null);
      setSession(null);
    }, []);
  
    useEffect(() => {
      setUnauthorizedHandler(logout);
    }, [logout]);

    useEffect(() => {
      if (!session || session.role !== "comite" || session.committee_id !== undefined) return;
      let active = true;
      void api<{ committee_id: string | null; permission: string | null }>("/auth/me")
        .then((actor) => {
          if (!active) return;
          const refreshed = { ...session, committee_id: actor.committee_id, permission: actor.permission };
          saveSession(refreshed);
          setSession(refreshed);
        })
        .catch((error: unknown) => {
          if (active && !(error instanceof ApiError && error.status === 401)) {
            console.error("Impossible de charger le rattachement de la commission.", error);
          }
        });
      return () => {
        active = false;
      };
    }, [session]);
  
    const value = useMemo<AuthCtx>(() => {
      const finish = (r: TokenResponse) => {
        const s: Session = {
          token: r.access_token,
          role: r.role,
          nom: r.nom,
          prenom: r.prenom,
          committee_id: r.committee_id ?? null,
          permission: r.permission ?? null,
        };
        saveSession(s);
        setSession(s);
      };
      return {
        session,
        logout,
        updateIdentity: (nom, prenom) => {
          if (!session) return;
          const updated = { ...session, nom, prenom };
          saveSession(updated);
          setSession(updated);
        },
        loginStudent: async (matricule, password) =>
          finish(await api<TokenResponse>("/auth/login/student", { method: "POST", body: { matricule, password } })),
        loginStaff: async (email, password) =>
          finish(await api<TokenResponse>("/auth/login/staff", { method: "POST", body: { email, password } })),
      };
    }, [session, logout]);
  
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
  }
  
  export function useAuth(): AuthCtx {
    const ctx = useContext(Ctx);
    if (!ctx) throw new Error("useAuth doit être utilisé dans AuthProvider");
    return ctx;
  }