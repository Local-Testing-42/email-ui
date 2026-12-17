import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { Flow, RagCollection, RunSummary, Team } from "../types";
import { describeFlowSchedule } from "../utils/flowSchedule";
import { RunHistorySection } from "./RunHistoryView";
import { TemplateManager } from "./TemplateManager";
import { Button } from "./ui";

export type FlowsSection = "saved" | "templates" | "active" | "runs" | "members";

type TemplatesTab = "replies" | "classification" | "rag";

type Props = {
  section: FlowsSection;
  onSectionChange: (section: FlowsSection) => void;
  flows: Flow[];
  runs: RunSummary[];
  runsLoading: boolean;
  togglingFlowId: number | null;
  onLoadFlow: (flow: Flow) => void;
  onNewFlow: () => void;
  onToggleActive: (flow: Flow) => void;
  onDeleteFlow?: (flow: Flow) => void;
  deletingFlowId?: number | null;
  onRefreshRuns: () => void;
  team?: Team | null;
  ownFlows?: Flow[];
  onTeamShared?: () => void;
};

function FlowRow({
  flow,
  togglingFlowId,
  onLoadFlow,
  onToggleActive,
  onDeleteFlow,
  deletingFlowId,
  onUnshare,
  unshareBusy,
}: {
  flow: Flow;
  togglingFlowId: number | null;
  onLoadFlow: (flow: Flow) => void;
  onToggleActive: (flow: Flow) => void;
  onDeleteFlow?: (flow: Flow) => void;
  deletingFlowId?: number | null;
  onUnshare?: (flowId: number) => void;
  unshareBusy?: boolean;
}) {
  const schedule = describeFlowSchedule(flow);
  return (
    <li className="dashboard-list-item">
      <div>
        <span className="dashboard-item-name">{flow.name}</span>
        {flow.active && <span className="pill pill-ok flow-active-pill">Active</span>}
        <p className="dashboard-item-desc muted">
          {flow.mailbox_email}
          {schedule ? ` · runs ${schedule}` : ""}
          {flow.shared_by_email ? ` · shared by ${flow.shared_by_email}` : ""}
        </p>
      </div>
      <div className="row gap" style={{ margin: 0 }}>
        <Button
          size="sm"
          loading={togglingFlowId === flow.id}
          onClick={() => onToggleActive(flow)}
        >
          {flow.active ? "Deactivate" : "Activate"}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onLoadFlow(flow)}>
          Open
        </Button>
        {onDeleteFlow && (
          <Button
            size="sm"
            variant="danger"
            loading={deletingFlowId === flow.id}
            onClick={() => onDeleteFlow(flow)}
          >
            Delete
          </Button>
        )}
        {onUnshare && (
          <Button
            size="sm"
            variant="danger"
            loading={unshareBusy}
            onClick={() => onUnshare(flow.id)}
          >
            Unshare
          </Button>
        )}
      </div>
    </li>
  );
}

function TemplatesSection() {
  const [tab, setTab] = useState<TemplatesTab>("replies");
  const [ragCollections, setRagCollections] = useState<RagCollection[]>([]);
  const [ragLoading, setRagLoading] = useState(false);
  const [ragError, setRagError] = useState<string | null>(null);
  const [ragBusyId, setRagBusyId] = useState<number | null>(null);

  const refreshRag = () => {
    setRagLoading(true);
    setRagError(null);
    api
      .listRagCollections()
      .then(setRagCollections)
      .catch((e) => setRagError(e instanceof Error ? e.message : "Failed to load collections"))
      .finally(() => setRagLoading(false));
  };

  useEffect(() => {
    refreshRag();
  }, []);

  useEffect(() => {
    if (tab === "rag") refreshRag();
  }, [tab]);

  const TABS: { id: TemplatesTab; label: string }[] = [
    { id: "replies", label: "Auto replies" },
    { id: "classification", label: "Classification" },
    { id: "rag", label: `RAG (${ragCollections.length})` },
  ];

  const deleteCollection = async (id: number) => {
    setRagBusyId(id);
    try {
      await api.deleteRagCollection(id);
      setRagCollections((prev) => prev.filter((c) => c.id !== id));
    } catch (e) {
      setRagError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setRagBusyId(null);
    }
  };

  return (
    <div>
      <nav className="library-tabs library-subtabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? "tab active" : "tab"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "replies" && (
        <TemplateManager
          kindLabel="reply template"
          emptyHint="Reusable auto-reply bodies - pick one in a flow's Reply node."
          previewKey="body"
          previewHtml
          fields={[
            {
              key: "body",
              label: "Body",
              kind: "richtext",
            },
          ]}
          list={api.listReplyTemplates}
          create={(v) => api.createReplyTemplate(v.name, v.body)}
          update={(id, v) => api.updateReplyTemplate(id, { name: v.name, body: v.body })}
          remove={api.deleteReplyTemplate}
        />
      )}

      {tab === "classification" && (
        <TemplateManager
          kindLabel="classification template"
          emptyHint="Reusable category sets and rules - pick one in a flow's Classify node."
          previewKey="categories"
          fields={[
            {
              key: "categories",
              label: "Categories (one per line)",
              kind: "textarea",
              rows: 6,
              placeholder: "URGENT\nBILLING\nGENERAL\nOTHER",
            },
            {
              key: "rules",
              label: "Classification rules (optional)",
              kind: "textarea",
              rows: 6,
              placeholder: "How to decide the category for each email...",
            },
          ]}
          list={api.listClassificationTemplates}
          create={(v) =>
            api.createClassificationTemplate({
              name: v.name,
              categories: v.categories,
              rules: v.rules,
            })
          }
          update={(id, v) =>
            api.updateClassificationTemplate(id, {
              name: v.name,
              categories: v.categories,
              rules: v.rules,
            })
          }
          remove={api.deleteClassificationTemplate}
        />
      )}

      {tab === "rag" && (
        <div>
          <div className="spread" style={{ marginBottom: 10 }}>
            <p className="muted" style={{ margin: 0 }}>
              Persistent RAG collections created by Embed inbox nodes.
            </p>
            <Button size="sm" onClick={refreshRag} loading={ragLoading}>
              Refresh
            </Button>
          </div>
          {ragError && <div className="banner banner-err">{ragError}</div>}
          {!ragLoading && ragCollections.length === 0 ? (
            <div className="card center-panel-card">
              <p className="muted" style={{ margin: 0 }}>
                No RAG collections yet. Run an Embed inbox node in a dry-run to create one.
              </p>
            </div>
          ) : (
            <ul className="dashboard-list">
              {ragCollections.map((c) => (
                <li key={c.id} className="dashboard-list-item">
                  <div>
                    <span className="dashboard-item-name">{c.name}</span>
                    <span className="pill" style={{ marginLeft: 8 }}>
                      {c.chunk_count} chunks
                    </span>
                    <p className="dashboard-item-desc muted">
                      {c.key} · {c.mailbox_email}
                      {c.embedding_model ? ` · ${c.embedding_model}` : ""}
                      {" · "}
                      updated {new Date(c.updated_at).toLocaleString()}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={ragBusyId === c.id}
                    onClick={() => deleteCollection(c.id)}
                  >
                    Delete
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function MembersSection({ team }: { team: Team }) {
  return (
    <div className="card center-panel-card">
      <p className="muted" style={{ marginTop: 0 }}>
        Membership comes from your login group claims. Members can open and contribute to shared
        flows.
      </p>
      {team.members.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          No members yet.
        </p>
      ) : (
        <ul className="dashboard-list">
          {team.members.map((m) => (
            <li key={m.email} className="dashboard-list-item">
              <div>
                <span className="dashboard-item-name">{m.email}</span>
                <p className="dashboard-item-desc muted">
                  Joined {new Date(m.joined_at).toLocaleString()}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FlowsView({
  section,
  onSectionChange,
  flows,
  runs,
  runsLoading,
  togglingFlowId,
  onLoadFlow,
  onNewFlow,
  onToggleActive,
  onDeleteFlow,
  deletingFlowId = null,
  onRefreshRuns,
  team = null,
  ownFlows = [],
  onTeamShared,
}: Props) {
  const isTeam = team != null;
  const [teamFlows, setTeamFlows] = useState<Flow[]>([]);
  const [teamFlowsLoading, setTeamFlowsLoading] = useState(false);
  const [shareFlowId, setShareFlowId] = useState<number | "">("");
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const refreshTeamFlows = useCallback(async () => {
    if (!team) {
      setTeamFlows([]);
      return;
    }
    setTeamFlowsLoading(true);
    setShareError(null);
    try {
      setTeamFlows(await api.listTeamFlows(team.id));
    } catch (e) {
      setTeamFlows([]);
      setShareError(e instanceof Error ? e.message : "Failed to load team flows");
    } finally {
      setTeamFlowsLoading(false);
    }
  }, [team]);

  useEffect(() => {
    setShareFlowId("");
    refreshTeamFlows();
  }, [refreshTeamFlows]);

  const displayFlows = isTeam ? teamFlows : flows;
  const activeFlows = displayFlows.filter((f) => f.active);
  const flowIds = useMemo(() => new Set(displayFlows.map((f) => f.id)), [displayFlows]);
  const displayRuns = isTeam ? runs.filter((r) => flowIds.has(r.flow_id)) : runs;

  const shareableFlows = useMemo(() => {
    const sharedIds = new Set(teamFlows.map((f) => f.id));
    return ownFlows.filter((f) => !sharedIds.has(f.id));
  }, [ownFlows, teamFlows]);

  const TABS: { id: FlowsSection; label: string }[] = [
    { id: "saved", label: `Saved (${displayFlows.length})` },
    { id: "templates", label: "Library" },
    { id: "active", label: `Active (${activeFlows.length})` },
    { id: "runs", label: `Runs (${displayRuns.length})` },
    ...(isTeam
      ? [{ id: "members" as const, label: `Members (${team.member_count})` }]
      : []),
  ];

  const activeSection =
    !isTeam && section === "members" ? "saved" : section;

  const share = async () => {
    if (!team || shareFlowId === "") return;
    setShareBusy(true);
    setShareError(null);
    try {
      await api.shareFlowToTeam(team.id, Number(shareFlowId));
      setTeamFlows(await api.listTeamFlows(team.id));
      setShareFlowId("");
      onTeamShared?.();
    } catch (e) {
      setShareError(e instanceof Error ? e.message : "Share failed");
    } finally {
      setShareBusy(false);
    }
  };

  const unshare = async (flowId: number) => {
    if (!team) return;
    setShareBusy(true);
    setShareError(null);
    try {
      await api.unshareFlowFromTeam(team.id, flowId);
      setTeamFlows(await api.listTeamFlows(team.id));
      onTeamShared?.();
    } catch (e) {
      setShareError(e instanceof Error ? e.message : "Unshare failed");
    } finally {
      setShareBusy(false);
    }
  };

  return (
    <div className="dashboard-home">
      <header className="dashboard-hero">
        <div>
          <h1 className="dashboard-title">{isTeam ? team.name : "Flows"}</h1>
          <p className="dashboard-subtitle muted">
            {isTeam
              ? `${team.description || team.key} · shared flows and team members.`
              : "Your saved flows, active automations, and run history."}
          </p>
        </div>
        <Button variant="primary" onClick={onNewFlow}>
          New flow
        </Button>
      </header>

      <nav className="library-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={activeSection === t.id ? "tab active" : "tab"}
            onClick={() => onSectionChange(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {shareError && <div className="banner banner-err">{shareError}</div>}

      {activeSection === "saved" && (
        <>
          {isTeam && (
            <div className="card center-panel-card" style={{ marginBottom: 14 }}>
              <div className="section-title" style={{ marginTop: 0 }}>
                Share a flow
              </div>
              <div className="row gap" style={{ margin: 0 }}>
                <select
                  value={shareFlowId}
                  onChange={(e) =>
                    setShareFlowId(e.target.value ? Number(e.target.value) : "")
                  }
                >
                  <option value="">Share a flow…</option>
                  {shareableFlows.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  loading={shareBusy}
                  disabled={shareFlowId === ""}
                  onClick={share}
                >
                  Share
                </Button>
              </div>
            </div>
          )}
          {teamFlowsLoading && isTeam ? (
            <div className="card center-panel-card">
              <p className="muted" style={{ margin: 0 }}>
                Loading flows…
              </p>
            </div>
          ) : displayFlows.length === 0 ? (
            <div className="card center-panel-card">
              <p className="muted" style={{ margin: 0 }}>
                {isTeam
                  ? "No flows shared with this team yet. Share one of yours above."
                  : "No saved flows yet. Create one with New flow, or fork a CCAIS template."}
              </p>
            </div>
          ) : (
            <div className="card center-panel-card">
              <ul className="dashboard-list">
                {displayFlows.map((f) => (
                  <FlowRow
                    key={f.id}
                    flow={f}
                    togglingFlowId={togglingFlowId}
                    onLoadFlow={onLoadFlow}
                    onToggleActive={onToggleActive}
                    onDeleteFlow={isTeam ? undefined : onDeleteFlow}
                    deletingFlowId={deletingFlowId}
                    onUnshare={isTeam ? unshare : undefined}
                    unshareBusy={shareBusy}
                  />
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {activeSection === "templates" && <TemplatesSection />}

      {activeSection === "active" &&
        (activeFlows.length === 0 ? (
          <div className="card center-panel-card">
            <p className="muted" style={{ marginTop: 0 }}>
              Nothing is active yet. Activate a saved flow to switch it on for its inbox.
            </p>
            <Button size="sm" onClick={() => onSectionChange("saved")}>
              Browse saved flows
            </Button>
          </div>
        ) : (
          <div className="card center-panel-card">
            <ul className="dashboard-list">
              {activeFlows.map((f) => (
                <FlowRow
                  key={f.id}
                  flow={f}
                  togglingFlowId={togglingFlowId}
                  onLoadFlow={onLoadFlow}
                  onToggleActive={onToggleActive}
                  onDeleteFlow={isTeam ? undefined : onDeleteFlow}
                  deletingFlowId={deletingFlowId}
                  onUnshare={isTeam ? unshare : undefined}
                  unshareBusy={shareBusy}
                />
              ))}
            </ul>
          </div>
        ))}

      {activeSection === "runs" && (
        <RunHistorySection
          runs={displayRuns}
          loading={runsLoading}
          onRefresh={onRefreshRuns}
        />
      )}

      {activeSection === "members" && team && <MembersSection team={team} />}
    </div>
  );
}
