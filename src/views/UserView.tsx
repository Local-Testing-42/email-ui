import { useCallback, useEffect, useMemo, useState } from "react";
import { useEdgesState, useNodesState } from "reactflow";
import type { Edge, Node } from "reactflow";
import { api } from "../api/client";
import { EditorHelpDrawer } from "../builder/EditorHelpDrawer";
import { FlowCanvas } from "../builder/FlowCanvas";
import { FlowProblems } from "../builder/FlowProblems";
import { NodeConfigPanel } from "../builder/NodeConfigPanel";
import { NodePalette } from "../builder/NodePalette";
import { RunResultsDrawer } from "../builder/RunResultsDrawer";
import { scopeMemberIds, validateFlow } from "../builder/validateFlow";
import { CcaisTemplatesView } from "../components/CcaisTemplatesView";
import { FlowsView, type FlowsSection } from "../components/FlowsView";
import { MailboxView } from "../components/MailboxView";
import { Button } from "../components/ui";
import { type WorkspaceSelection } from "../components/FlowSidebar";
import type {
  Flow,
  FlowDocument,
  MailboxSummary,
  NodeIoEntry,
  NodeRunStatus,
  Preload,
  RunResult,
  RunSummary,
  Team,
  Template,
  TokenUsage,
} from "../types";

type Screen = "browse" | "editor";

const ACTIVE_MAILBOX_KEY = "ccais_active_mailbox_id";

function isTokenUsage(value: unknown): value is TokenUsage {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.prompt_tokens === "number" ||
    typeof row.completion_tokens === "number" ||
    typeof row.total_tokens === "number"
  );
}

function usageFromChatResponses(
  responses: unknown,
  nodeId: string
): TokenUsage | undefined {
  if (!Array.isArray(responses)) return undefined;
  for (let i = responses.length - 1; i >= 0; i--) {
    const row = responses[i] as { node?: string; usage?: unknown } | null;
    if (row && row.node === nodeId && isTokenUsage(row.usage)) return row.usage;
  }
  for (let i = responses.length - 1; i >= 0; i--) {
    const row = responses[i] as { usage?: unknown } | null;
    if (row && isTokenUsage(row.usage)) return row.usage;
  }
  return undefined;
}

function usageFromDetail(detail: string | undefined): TokenUsage | undefined {
  if (!detail) return undefined;
  const match = detail.match(/(\d+) tokens \(prompt=(\d+), completion=(\d+)\)/);
  if (!match) return undefined;
  return {
    total_tokens: Number(match[1]),
    prompt_tokens: Number(match[2]),
    completion_tokens: Number(match[3]),
  };
}

function usageFromNodeIo(nodeIo: NodeIoEntry | undefined, nodeId: string): TokenUsage | undefined {
  if (!nodeIo || typeof nodeIo.output !== "object" || nodeIo.output === null) {
    return usageFromDetail(nodeIo?.detail);
  }
  const output = nodeIo.output as { usage?: unknown; chat_responses?: unknown };
  if (isTokenUsage(output.usage)) return output.usage;
  return (
    usageFromChatResponses(output.chat_responses, nodeId) ??
    usageFromDetail(nodeIo.detail)
  );
}

type Props = {
  selection: WorkspaceSelection;
  onSelectionChange: (selection: WorkspaceSelection) => void;
  teams: Team[];
  onRefreshTeams: () => void;
  onCollapseSidebar?: () => void;
};

function dedupeMailboxes(items: MailboxSummary[]): MailboxSummary[] {
  const seen = new Set<string>();
  return items.filter((m) => {
    const key = m.email.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function UserView({
  selection,
  onSelectionChange,
  teams,
  onRefreshTeams,
  onCollapseSidebar,
}: Props) {
  const [screen, setScreen] = useState<Screen>("browse");
  const [flowsSection, setFlowsSection] = useState<FlowsSection>("saved");
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [templates, setTemplates] = useState<Template[]>([]);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [runsLoading, setRunsLoading] = useState(false);
  const [mailboxes, setMailboxes] = useState<MailboxSummary[]>([]);
  const [activeMailboxId, setActiveMailboxId] = useState<number | null>(() => {
    const stored = localStorage.getItem(ACTIVE_MAILBOX_KEY);
    return stored ? Number(stored) : null;
  });
  const [preload, setPreload] = useState<Preload | null>(null);

  const [flowName, setFlowName] = useState("Untitled flow");
  const [currentFlowId, setCurrentFlowId] = useState<number | null>(null);

  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingFlowId, setTogglingFlowId] = useState<number | null>(null);
  const [deletingFlowId, setDeletingFlowId] = useState<number | null>(null);
  const [preloading, setPreloading] = useState(false);
  const [addingMailbox, setAddingMailbox] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  const activeMailbox = useMemo(
    () => mailboxes.find((m) => m.id === activeMailboxId) ?? mailboxes[0] ?? null,
    [mailboxes, activeMailboxId]
  );

  const refreshFlows = useCallback(() => {
    api.listFlows().then(setFlows).catch(() => undefined);
  }, []);

  const refreshRuns = useCallback(async () => {
    setRunsLoading(true);
    try {
      setRuns(await api.listRuns());
    } catch {
      /* ignore */
    } finally {
      setRunsLoading(false);
    }
  }, []);

  const refreshMailboxes = useCallback(async () => {
    try {
      const data = await api.myMailboxes();
      const unique = dedupeMailboxes(data.mailboxes);
      setMailboxes(unique);
      setActiveMailboxId((current) => {
        if (current && unique.some((m) => m.id === current)) return current;
        if (data.primary_mailbox_id != null && unique.some((m) => m.id === data.primary_mailbox_id)) {
          return data.primary_mailbox_id;
        }
        return unique[0]?.id ?? null;
      });
    } catch {
      /* ignore */
    }
  }, []);

  const doPreload = useCallback(async (mailboxId: number) => {
    setPreloading(true);
    setError(null);
    try {
      setPreload(await api.preloadMailbox(mailboxId));
    } catch (e) {
      setPreload(null);
      setError(e instanceof Error ? e.message : "Failed to load mailbox folders");
    } finally {
      setPreloading(false);
    }
  }, []);

  useEffect(() => {
    api.listTemplates().then(setTemplates).catch(() => undefined);
    refreshFlows();
    refreshMailboxes();
    refreshRuns();
  }, [refreshFlows, refreshMailboxes, refreshRuns]);

  useEffect(() => {
    if (activeMailboxId != null) {
      localStorage.setItem(ACTIVE_MAILBOX_KEY, String(activeMailboxId));
    }
  }, [activeMailboxId]);

  useEffect(() => {
    if (activeMailbox?.integrated && activeMailbox.id != null) {
      doPreload(activeMailbox.id);
    } else {
      setPreload(null);
    }
  }, [activeMailbox, doPreload]);

  const document: FlowDocument = useMemo(
    () => ({
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.type ?? "",
        position: n.position,
        data: { label: n.data?.label, config: n.data?.config ?? {} },
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
      })),
    }),
    [nodes, edges]
  );

  const problems = useMemo(() => validateFlow(document), [document]);
  const errorCount = useMemo(
    () => problems.filter((p) => p.severity === "error").length,
    [problems]
  );

  // Highlight the Parallel/Loop scope of the selected node (className only,
  // which is excluded from `document`, so this doesn't retrigger itself).
  useEffect(() => {
    const scope = new Set(selectedId ? scopeMemberIds(document, selectedId) : []);
    setNodes((nds) => {
      let changed = false;
      const next = nds.map((n) => {
        const inScope = scope.has(n.id);
        const has = (n.className ?? "").split(" ").includes("rf-in-scope");
        if (inScope === has) return n;
        changed = true;
        const classes = (n.className ?? "").split(" ").filter((c) => c && c !== "rf-in-scope");
        if (inScope) classes.push("rf-in-scope");
        return { ...n, className: classes.join(" ") || undefined };
      });
      return changed ? next : nds;
    });
  }, [selectedId, document, setNodes]);

  const openEditor = () => setScreen("editor");

  const loadDocument = (doc: FlowDocument) => {
    setNodes((doc.nodes ?? []) as unknown as Node[]);
    setEdges((doc.edges ?? []) as unknown as Edge[]);
    setSelectedId(null);
    setResult(null);
    setResultsOpen(false);
  };

  const loadFlow = (flow: Flow) => {
    loadDocument(flow.document);
    setFlowName(flow.name);
    setCurrentFlowId(flow.id);
    setActiveMailboxId(flow.mailbox_id);
    setInfo(`Loaded saved flow "${flow.name}".`);
    setError(null);
    openEditor();
  };

  const handleTemplateForked = (flow: Flow, teamId: number | null) => {
    refreshFlows();
    onRefreshTeams();
    if (teamId != null) {
      onSelectionChange({ kind: "team", teamId });
      setInfo(`Forked "${flow.name}" into the team workspace.`);
      setError(null);
      setScreen("browse");
      return;
    }
    loadFlow(flow);
    setInfo(`Forked "${flow.name}" into your workspace.`);
  };

  const startNewFlow = () => {
    if (!activeMailbox) {
      setError("Add an inbox before creating a flow.");
      onSelectionChange({ kind: "mailbox" });
      return;
    }
    loadDocument({ nodes: [], edges: [] });
    setFlowName("Untitled flow");
    setCurrentFlowId(null);
    setInfo(null);
    setError(null);
    onCollapseSidebar?.();
    openEditor();
  };

  const goHome = () => {
    setCancelConfirmOpen(false);
    setScreen("browse");
    onSelectionChange({ kind: "flow_manager" });
    setInfo(null);
  };

  useEffect(() => {
    if (selection.kind === "flow_manager") {
      refreshRuns();
      setFlowsSection((s) => (s === "members" ? "saved" : s));
    }
    setScreen((prev) => {
      if (prev === "editor") {
        setInfo(null);
        return "browse";
      }
      return prev;
    });
  }, [selection, refreshRuns]);

  const onTeamShared = () => {
    refreshFlows();
    onRefreshTeams();
  };

  const markNodesWithIo = useCallback(
    (nodeIo: Record<string, NodeIoEntry> | undefined, chatResponses?: RunResult["chat_responses"]) => {
      const ids = new Set(Object.keys(nodeIo || {}));
      setNodes((nds) =>
        nds.map((n) => {
          const usage =
            usageFromNodeIo(nodeIo?.[n.id], n.id) ??
            usageFromChatResponses(chatResponses, n.id);
          const nextData = {
            ...n.data,
            hasIo: ids.has(n.id),
          } as Record<string, unknown>;
          if (usage) nextData.tokenUsage = usage;
          return { ...n, data: nextData };
        })
      );
    },
    [setNodes]
  );

  const toggleFlowActive = async (flow: Flow) => {
    setTogglingFlowId(flow.id);
    setError(null);
    try {
      const updated = await api.updateFlow(flow.id, { active: !flow.active });
      setFlows((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update flow");
    } finally {
      setTogglingFlowId(null);
    }
  };

  const deleteFlow = async (flow: Flow) => {
    if (!window.confirm(`Delete "${flow.name}"? This cannot be undone.`)) return;
    setDeletingFlowId(flow.id);
    setError(null);
    try {
      await api.deleteFlow(flow.id);
      setFlows((prev) => prev.filter((f) => f.id !== flow.id));
      if (currentFlowId === flow.id) {
        setCurrentFlowId(null);
        setFlowName("Untitled flow");
        setNodes([]);
        setEdges([]);
        setSelectedId(null);
        setResult(null);
        setResultsOpen(false);
        setScreen("browse");
      }
      setInfo(`Deleted "${flow.name}".`);
      refreshRuns();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete flow");
    } finally {
      setDeletingFlowId(null);
    }
  };

  const handleSelectMailbox = (mailboxId: number) => {
    setActiveMailboxId(mailboxId);
  };

  const handleAddMailbox = async (email: string, code?: string) => {
    setAddingMailbox(true);
    setError(null);
    try {
      const mb = await api.addMailbox(email, code);
      await refreshMailboxes();
      setActiveMailboxId(mb.id);
      setInfo(`Added inbox ${mb.email}.`);
    } finally {
      setAddingMailbox(false);
    }
  };

  const handleRemoveMailbox = async (mailboxId: number) => {
    setError(null);
    try {
      await api.removeMailbox(mailboxId);
      await refreshMailboxes();
      if (activeMailboxId === mailboxId) {
        setPreload(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to remove inbox");
    }
  };

  const updateNode = (
    nodeId: string,
    patch: { label?: string; config?: Record<string, unknown> }
  ) => {
    setNodes((nds) =>
      nds.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              data: {
                ...n.data,
                ...(patch.label !== undefined ? { label: patch.label } : {}),
                ...(patch.config !== undefined ? { config: patch.config } : {}),
              },
            }
          : n
      )
    );
  };

  const deleteNode = (nodeId: string) => {
    setNodes((nds) => nds.filter((n) => n.id !== nodeId));
    setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
    if (selectedId === nodeId) setSelectedId(null);
  };

  const doSave = async () => {
    if (nodes.length === 0) {
      setError("Add at least one node before saving.");
      return;
    }
    if (errorCount > 0) {
      setError(`Fix ${errorCount} connection error${errorCount > 1 ? "s" : ""} before saving.`);
      return;
    }
    if (!activeMailbox) {
      setError("Select an inbox before saving.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (currentFlowId) {
        const f = await api.updateFlow(currentFlowId, { name: flowName, document });
        setInfo(`Saved "${f.name}".`);
      } else {
        const f = await api.createFlow(flowName, document, activeMailbox.email);
        setCurrentFlowId(f.id);
        setInfo(`Created "${f.name}".`);
      }
      refreshFlows();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const setNodeRunStatus = useCallback(
    (nodeId: string, runStatus: NodeRunStatus | undefined) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, runStatus } } : n
        )
      );
    },
    [setNodes]
  );

  const clearNodeRunStatus = useCallback(() => {
    setNodes((nds) =>
      nds.map((n) => {
        if (!n.data?.runStatus && !n.data?.tokenUsage) return n;
        const { runStatus: _rs, tokenUsage: _tu, ...rest } = n.data as {
          runStatus?: NodeRunStatus;
          tokenUsage?: TokenUsage;
        };
        return { ...n, data: rest };
      })
    );
  }, [setNodes]);

  const doRun = async () => {
    if (errorCount > 0) {
      setError(`Fix ${errorCount} connection error${errorCount > 1 ? "s" : ""} before running.`);
      return;
    }
    if (!activeMailbox) {
      setError("Select an inbox before running a dry-run.");
      return;
    }
    setRunning(true);
    setError(null);
    setResult(api.emptyRunResult());
    setResultsOpen(true);
    clearNodeRunStatus();
    try {
      await api.dryRunStream(
        { flow_id: currentFlowId ?? undefined, document, mailbox_email: activeMailbox.email },
        {
          onNodeStart: ({ node_id }) => setNodeRunStatus(node_id, "running"),
          onNodeDone: (entry) => {
            const usage =
              (entry.node_io ? usageFromNodeIo(entry.node_io, entry.node) : undefined) ??
              usageFromDetail(entry.detail);
            setNodes((nds) =>
              nds.map((n) =>
                n.id === entry.node
                  ? {
                      ...n,
                      data: {
                        ...n.data,
                        runStatus: entry.status as NodeRunStatus,
                        ...(entry.node_io ? { hasIo: true } : {}),
                        ...(usage ? { tokenUsage: usage } : {}),
                      },
                    }
                  : n
              )
            );
            setResult((prev) => {
              const base = prev ?? api.emptyRunResult();
              const node_io = { ...(base.node_io || {}) };
              if (entry.node_io) node_io[entry.node] = entry.node_io;
              return {
                ...base,
                node_log: [...base.node_log, entry],
                node_io,
              };
            });
          },
          onComplete: ({ result }) => {
            setResult(result);
            markNodesWithIo(result.node_io, result.chat_responses);
            setInfo(null);
          },
          onError: (message) => setError(message),
        }
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dry-run failed");
    } finally {
      setRunning(false);
      if (currentFlowId) refreshRuns();
    }
  };

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;
  const selectedNodeIo =
    selectedId && result?.node_io ? result.node_io[selectedId] ?? null : null;
  const selectedTeam =
    selection.kind === "team"
      ? teams.find((t) => t.id === selection.teamId) ?? null
      : null;
  const showInboxBanner =
    mailboxes.length === 0 &&
    screen === "browse" &&
    selection.kind !== "mailbox" &&
    selection.kind !== "ccais_templates";

  const renderCenterView = () => {
    if (selection.kind === "mailbox") {
      return (
        <MailboxView
          mailboxes={mailboxes}
          activeMailboxId={activeMailbox?.id ?? null}
          preload={preload}
          preloading={preloading}
          adding={addingMailbox}
          onSelectMailbox={handleSelectMailbox}
          onAddMailbox={handleAddMailbox}
          onRemoveMailbox={handleRemoveMailbox}
          onRefresh={() => activeMailbox?.id != null && doPreload(activeMailbox.id)}
        />
      );
    }
    if (selection.kind === "ccais_templates") {
      return (
        <CcaisTemplatesView
          templates={templates}
          teams={teams}
          mailboxes={mailboxes}
          activeMailboxId={activeMailbox?.id ?? null}
          onForked={handleTemplateForked}
        />
      );
    }
    if (selection.kind === "team") {
      if (!selectedTeam) {
        return (
          <div className="card center-panel-card">
            <p className="muted" style={{ margin: 0 }}>
              Team not found. Pick another team from the sidebar.
            </p>
          </div>
        );
      }
      return (
        <FlowsView
          section={flowsSection}
          onSectionChange={setFlowsSection}
          flows={flows}
          runs={runs}
          runsLoading={runsLoading}
          togglingFlowId={togglingFlowId}
          onLoadFlow={loadFlow}
          onNewFlow={startNewFlow}
          onToggleActive={toggleFlowActive}
          onRefreshRuns={refreshRuns}
          team={selectedTeam}
          ownFlows={flows}
          onTeamShared={onTeamShared}
        />
      );
    }
      return (
        <FlowsView
          section={flowsSection}
          onSectionChange={setFlowsSection}
          flows={flows}
          runs={runs}
          runsLoading={runsLoading}
          togglingFlowId={togglingFlowId}
          onLoadFlow={loadFlow}
          onNewFlow={startNewFlow}
          onToggleActive={toggleFlowActive}
          onDeleteFlow={deleteFlow}
          deletingFlowId={deletingFlowId}
          onRefreshRuns={refreshRuns}
        />
      );
  };

  return (
    <div className="user-workspace">
      {showInboxBanner && (
        <div className="workspace-banner banner banner-warn">
          No inboxes linked - open Inboxes in the sidebar to add one, or you will be asked to
          reconnect on next sign-in.
        </div>
      )}
      {error && <div className="workspace-banner banner banner-err">{error}</div>}
      {info && <div className="workspace-banner banner">{info}</div>}

      <div className="user-main">
        {screen === "browse" ? (
          <div className="center-panel">{renderCenterView()}</div>
        ) : (
          <div className="builder-workspace">
            <EditorHelpDrawer open={helpOpen} onClose={() => setHelpOpen(false)} />
            {result && (
              <RunResultsDrawer
                open={resultsOpen}
                onToggle={() => setResultsOpen((open) => !open)}
                result={result}
                running={running}
              />
            )}
            <div className="builder-toolbar spread">
              <div className="row gap" style={{ margin: 0, alignItems: "center" }}>
                <Button variant="ghost" onClick={() => setCancelConfirmOpen(true)}>
                  Cancel
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setHelpOpen(true)}
                >
                  How to
                </Button>
                <input
                  className="flow-name-input"
                  value={flowName}
                  onChange={(e) => setFlowName(e.target.value)}
                  placeholder="Flow name"
                />
                {mailboxes.length > 0 && (
                  <select
                    className="mailbox-select"
                    value={activeMailbox?.id ?? ""}
                    onChange={(e) => setActiveMailboxId(Number(e.target.value))}
                  >
                    {mailboxes.map((mb) => (
                      <option key={mb.id} value={mb.id}>
                        {mb.email}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="row gap" style={{ margin: 0 }}>
                <Button
                  onClick={doSave}
                  loading={saving}
                  disabled={nodes.length === 0 || errorCount > 0}
                  title={
                    errorCount > 0
                      ? `Fix ${errorCount} connection error${errorCount > 1 ? "s" : ""} to enable`
                      : undefined
                  }
                >
                  {currentFlowId ? "Save" : "Create flow"}
                </Button>
                <Button
                  variant="primary"
                  onClick={doRun}
                  loading={running}
                  disabled={nodes.length === 0 || errorCount > 0}
                  title={
                    errorCount > 0
                      ? `Fix ${errorCount} connection error${errorCount > 1 ? "s" : ""} to enable`
                      : undefined
                  }
                >
                  Run dry-run
                </Button>
              </div>
            </div>

            <FlowProblems problems={problems} onSelectNode={setSelectedId} />

            <div className="builder">
              <NodePalette />
              <FlowCanvas
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                setNodes={setNodes}
                setEdges={setEdges}
                onSelectNode={setSelectedId}
              />
              <NodeConfigPanel
                node={selectedNode}
                onChange={updateNode}
                onDelete={deleteNode}
                nodeIo={selectedNodeIo}
              />
            </div>
          </div>
        )}
      </div>

      {cancelConfirmOpen && (
        <div className="modal-overlay" onClick={() => setCancelConfirmOpen(false)}>
          <div
            className="card modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-flow-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="cancel-flow-title">Are you sure?</h3>
            </div>
            <p className="muted" style={{ marginTop: 0 }}>
              Your changes won&apos;t be saved. Leave this flow without saving?
            </p>
            <div className="row gap" style={{ margin: 0, justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setCancelConfirmOpen(false)}>
                Keep editing
              </Button>
              <Button variant="danger" onClick={goHome}>
                Discard & leave
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
