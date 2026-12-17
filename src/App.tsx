import { useCallback, useEffect, useState } from "react";
import { api } from "./api/client";
import { useSession } from "./auth/session";
import { FlowSidebar, type SidebarSelection, type WorkspaceSelection } from "./components/FlowSidebar";
import { LoginView } from "./views/LoginView";
import { OnboardingView } from "./views/OnboardingView";
import { UserView } from "./views/UserView";
import { AdminView } from "./views/AdminView";
import type { Team } from "./types";

const SIDEBAR_COLLAPSED_KEY = "ccais_sidebar_collapsed";

export default function App() {
  const { principal, loading, logout } = useSession();
  const [mailboxesLoading, setMailboxesLoading] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [sidebarSelection, setSidebarSelection] = useState<SidebarSelection>({
    kind: "flow_manager",
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1"
  );
  const [teams, setTeams] = useState<Team[]>([]);

  const checkMailboxes = useCallback(async () => {
    setMailboxesLoading(true);
    try {
      const data = await api.myMailboxes();
      setNeedsOnboarding(data.mailboxes.length === 0);
    } catch {
      setNeedsOnboarding(true);
    } finally {
      setMailboxesLoading(false);
    }
  }, []);

  const finishOnboarding = useCallback(async () => {
    try {
      const data = await api.myMailboxes();
      setNeedsOnboarding(data.mailboxes.length === 0);
    } catch {
      setNeedsOnboarding(false);
    }
  }, []);

  const refreshTeams = useCallback(() => {
    api.listTeams().then(setTeams).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!principal) {
      setNeedsOnboarding(false);
      setMailboxesLoading(false);
      setTeams([]);
      return;
    }
    checkMailboxes();
    refreshTeams();
  }, [principal, checkMailboxes, refreshTeams]);

  const onSidebarCollapsedChange = (collapsed: boolean) => {
    setSidebarCollapsed(collapsed);
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
  };

  const onSidebarChange = (selection: SidebarSelection) => {
    setSidebarSelection(selection);
  };

  if (loading || (principal && mailboxesLoading)) {
    return <div className="center muted">Loading...</div>;
  }
  if (!principal) return <LoginView />;

  if (needsOnboarding) {
    return <OnboardingView onComplete={finishOnboarding} />;
  }

  const isAdmin = principal.role === "admin";
  const workspaceSelection: WorkspaceSelection =
    sidebarSelection.kind === "admin"
      ? { kind: "flow_manager" }
      : sidebarSelection;

  return (
    <div className="app app-shell">
      <FlowSidebar
        selection={sidebarSelection}
        onSelectionChange={onSidebarChange}
        teams={teams}
        collapsed={sidebarCollapsed}
        onCollapsedChange={onSidebarCollapsedChange}
        principal={principal}
        onLogout={logout}
      />
      <main
        className={
          sidebarSelection.kind === "admin" && isAdmin
            ? "content app-main"
            : "content content-flows app-main"
        }
      >
        {sidebarSelection.kind === "admin" && isAdmin ? (
          <AdminView />
        ) : (
          <UserView
            selection={workspaceSelection}
            onSelectionChange={onSidebarChange}
            teams={teams}
            onRefreshTeams={refreshTeams}
            onCollapseSidebar={() => onSidebarCollapsedChange(true)}
          />
        )}
      </main>
    </div>
  );
}
