import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api, clearToken, getToken, setToken } from "../api/client";
import type { Principal, Role } from "../types";

interface SessionState {
  principal: Principal | null;
  loading: boolean;
  login: (email: string, role: Role, groups?: string[]) => Promise<void>;
  logout: () => void;
}

const SessionContext = createContext<SessionState | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .whoami()
      .then(setPrincipal)
      .catch(() => clearToken())
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo<SessionState>(
    () => ({
      principal,
      loading,
      login: async (email, role, groups = []) => {
        const res = await api.login(email, role, groups);
        setToken(res.token);
        setPrincipal({
          email: res.email,
          role: res.role as Role,
          name: res.name,
          groups: res.groups ?? groups,
        });
      },
      logout: () => {
        clearToken();
        setPrincipal(null);
      },
    }),
    [principal, loading]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
