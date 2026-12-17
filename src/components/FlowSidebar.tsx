import { useMemo, useState, type ReactNode } from "react";
import type { Principal, Team } from "../types";
import { Button } from "./ui";

const PINNED_WORKSPACES_KEY = "ccais_pinned_workspace_ids";

export type WorkspaceSelection =
  | { kind: "flow_manager" }
  | { kind: "mailbox" }
  | { kind: "team"; teamId: number }
  | { kind: "ccais_templates" };

export type SidebarSelection = WorkspaceSelection | { kind: "admin" };

type Props = {
  selection: SidebarSelection;
  onSelectionChange: (selection: SidebarSelection) => void;
  teams: Team[];
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  principal: Principal;
  onLogout: () => void;
};

function loadPinnedIds(): number[] {
  try {
    const raw = localStorage.getItem(PINNED_WORKSPACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is number => typeof id === "number");
  } catch {
    return [];
  }
}

function savePinnedIds(ids: number[]) {
  localStorage.setItem(PINNED_WORKSPACES_KEY, JSON.stringify(ids));
}

function IconFlows() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M4 6h6v6H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 16h6v4H4z" strokeLinejoin="round" />
      <path d="M10 9h4M10 18h4M17 8v4" strokeLinecap="round" />
    </svg>
  );
}

function IconInbox() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path
        d="M4 8l2-4h12l2 4v10a2 2 0 01-2 2H6a2 2 0 01-2-2V8z"
        strokeLinejoin="round"
      />
      <path d="M4 8h5l2 3h2l2-3h5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconTemplates() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M8 4h11a2 2 0 012 2v12a2 2 0 01-2 2H8" strokeLinejoin="round" />
      <path d="M5 4h3v16H5a1 1 0 01-1-1V5a1 1 0 011-1z" strokeLinejoin="round" />
      <path d="M11 9h6M11 13h6M11 17h4" strokeLinecap="round" />
    </svg>
  );
}

function IconAdmin() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path
        d="M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7l8-4z"
        strokeLinejoin="round"
      />
      <path d="M9.5 12l1.5 1.5L14.5 10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconCollapse({ collapsed }: { collapsed: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      {collapsed ? (
        <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function IconPin({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M12 17v5" strokeLinecap="round" />
      <path
        d="M8 3h8l-1 6 2 2v2H7v-2l2-2L8 3z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NavItem({
  active,
  collapsed,
  label,
  icon,
  count,
  onClick,
}: {
  active: boolean;
  collapsed: boolean;
  label: string;
  icon: ReactNode;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={active ? "sidebar-nav-item active" : "sidebar-nav-item"}
      onClick={onClick}
      title={collapsed ? label : undefined}
    >
      <span className="sidebar-nav-icon">{icon}</span>
      <span className="sidebar-nav-label">{label}</span>
      {count != null && <span className="sidebar-nav-count">{count}</span>}
    </button>
  );
}

function workspaceInitial(name: string) {
  const trimmed = name.trim();
  return (trimmed[0] ?? "?").toUpperCase();
}

export function FlowSidebar({
  selection,
  onSelectionChange,
  teams,
  collapsed,
  onCollapsedChange,
  principal,
  onLogout,
}: Props) {
  const [pinnedIds, setPinnedIds] = useState<number[]>(loadPinnedIds);
  const isAdmin = principal.role === "admin";

  const sortedTeams = useMemo(() => {
    const pinIndex = new Map(pinnedIds.map((id, i) => [id, i]));
    return [...teams].sort((a, b) => {
      const ai = pinIndex.get(a.id);
      const bi = pinIndex.get(b.id);
      const aPinned = ai != null;
      const bPinned = bi != null;
      if (aPinned && bPinned) return ai - bi;
      if (aPinned) return -1;
      if (bPinned) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [teams, pinnedIds]);

  const togglePin = (teamId: number) => {
    setPinnedIds((prev) => {
      const next = prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId];
      savePinnedIds(next);
      return next;
    });
  };

  return (
    <aside className={collapsed ? "flow-sidebar collapsed" : "flow-sidebar"}>
      <div className="sidebar-header">
        <div className="sidebar-brand" title="CCAIS Email Platform">
          <span className="brand-mark">CCAIS</span>
          {!collapsed && <span className="brand-name">Email Platform</span>}
        </div>
        <button
          type="button"
          className="sidebar-collapse-btn"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => onCollapsedChange(!collapsed)}
        >
          <IconCollapse collapsed={collapsed} />
        </button>
      </div>

      <nav className="flow-sidebar-nav">
        {!collapsed && <div className="sidebar-section-label">Navigate</div>}
        <NavItem
          active={selection.kind === "flow_manager"}
          collapsed={collapsed}
          label="Flow Manager"
          icon={<IconFlows />}
          onClick={() => onSelectionChange({ kind: "flow_manager" })}
        />
        <NavItem
          active={selection.kind === "mailbox"}
          collapsed={collapsed}
          label="Inboxes"
          icon={<IconInbox />}
          onClick={() => onSelectionChange({ kind: "mailbox" })}
        />
        <NavItem
          active={selection.kind === "ccais_templates"}
          collapsed={collapsed}
          label="CCAIS Templates"
          icon={<IconTemplates />}
          onClick={() => onSelectionChange({ kind: "ccais_templates" })}
        />
        {isAdmin && (
          <NavItem
            active={selection.kind === "admin"}
            collapsed={collapsed}
            label="Admin"
            icon={<IconAdmin />}
            onClick={() => onSelectionChange({ kind: "admin" })}
          />
        )}

        {!collapsed && <div className="sidebar-section-label">Workspaces</div>}
        {sortedTeams.length === 0 ? (
          !collapsed && <div className="sidebar-nav-empty muted">No workspaces</div>
        ) : (
          sortedTeams.map((t) => {
            const active = selection.kind === "team" && selection.teamId === t.id;
            const pinned = pinnedIds.includes(t.id);
            return (
              <div key={t.id} className={active ? "sidebar-workspace-row active" : "sidebar-workspace-row"}>
                <button
                  type="button"
                  className={active ? "sidebar-nav-item active" : "sidebar-nav-item"}
                  title={collapsed ? t.name : undefined}
                  onClick={() => onSelectionChange({ kind: "team", teamId: t.id })}
                >
                  <span className="sidebar-nav-icon sidebar-workspace-initial" aria-hidden="true">
                    {workspaceInitial(t.name)}
                  </span>
                  <span className="sidebar-nav-label">{t.name}</span>
                  <span className="sidebar-nav-count">{t.flow_count}</span>
                </button>
                {!collapsed && (
                  <button
                    type="button"
                    className={pinned ? "sidebar-pin-btn pinned" : "sidebar-pin-btn"}
                    aria-label={pinned ? `Unpin ${t.name}` : `Pin ${t.name}`}
                    title={pinned ? "Unpin" : "Pin to top"}
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePin(t.id);
                    }}
                  >
                    <IconPin filled={pinned} />
                  </button>
                )}
              </div>
            );
          })
        )}
      </nav>

      <div className="sidebar-footer">
        {!collapsed ? (
          <>
            <div className="sidebar-user">
              <span className="sidebar-user-email" title={principal.email}>
                {principal.email}
              </span>
            </div>
            <Button variant="ghost" size="sm" fullWidth onClick={onLogout}>
              Sign out
            </Button>
          </>
        ) : (
          <button
            type="button"
            className="sidebar-nav-item"
            title={`Sign out (${principal.email})`}
            onClick={onLogout}
          >
            <span className="sidebar-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <path d="M10 7V5a2 2 0 012-2h7a2 2 0 012 2v14a2 2 0 01-2 2h-7a2 2 0 01-2-2v-2" strokeLinecap="round" />
                <path d="M15 12H3m0 0l3-3m-3 3l3 3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </button>
        )}
      </div>
    </aside>
  );
}
