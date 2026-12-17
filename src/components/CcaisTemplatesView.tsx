import { useEffect, useMemo, useState } from "react";
import ReactFlow, { Background, Controls, ReactFlowProvider } from "reactflow";
import type { Edge, Node } from "reactflow";
import { api } from "../api/client";
import { nodeTypes } from "../builder/nodes";
import type { Flow, MailboxSummary, Team, Template } from "../types";
import { Button } from "./ui";

type ForkTarget = "workspace" | number;

type Props = {
  templates: Template[];
  teams: Team[];
  mailboxes: MailboxSummary[];
  activeMailboxId: number | null;
  onForked: (flow: Flow, teamId: number | null) => void;
};

function TemplatePreview({ document }: { document: Template["document"] }) {
  const nodes = useMemo(
    () => (document.nodes ?? []) as unknown as Node[],
    [document]
  );
  const edges = useMemo(
    () => (document.edges ?? []) as unknown as Edge[],
    [document]
  );

  return (
    <div className="ccais-template-preview">
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag
          zoomOnScroll
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#2a2a2a" gap={18} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}

export function CcaisTemplatesView({
  templates,
  teams,
  mailboxes,
  activeMailboxId,
  onForked,
}: Props) {
  const [selectedId, setSelectedId] = useState<number | null>(
    templates[0]?.id ?? null
  );
  const [target, setTarget] = useState<ForkTarget>("workspace");
  const [mailboxId, setMailboxId] = useState<number | "">(
    activeMailboxId ?? mailboxes[0]?.id ?? ""
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedId != null && templates.some((t) => t.id === selectedId)) return;
    setSelectedId(templates[0]?.id ?? null);
  }, [templates, selectedId]);

  useEffect(() => {
    if (mailboxId !== "" && mailboxes.some((m) => m.id === mailboxId)) return;
    setMailboxId(activeMailboxId ?? mailboxes[0]?.id ?? "");
  }, [mailboxes, activeMailboxId, mailboxId]);

  const selected = templates.find((t) => t.id === selectedId) ?? null;
  const mailbox =
    mailboxId === ""
      ? null
      : mailboxes.find((m) => m.id === mailboxId) ?? null;

  const fork = async () => {
    if (!selected || !mailbox) {
      setError("Select an inbox before forking this template.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const flow = await api.createFlow(
        selected.name,
        selected.document,
        mailbox.email
      );
      const teamId = target === "workspace" ? null : target;
      if (teamId != null) {
        await api.shareFlowToTeam(teamId, flow.id);
      }
      onForked(flow, teamId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fork template");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dashboard-home ccais-templates-page">
      <header className="dashboard-hero ccais-templates-hero">
        <div>
          <h1 className="dashboard-title">CCAIS Templates</h1>
          <p className="dashboard-subtitle muted">
            Official starter flows from CCAIS. Preview a template, then fork it into your
            workspace or a team.
          </p>
        </div>
      </header>

      {error && <div className="banner banner-err">{error}</div>}

      {templates.length === 0 ? (
        <div className="card center-panel-card">
          <p className="muted" style={{ margin: 0 }}>
            No CCAIS templates are available yet.
          </p>
        </div>
      ) : (
        <div className="ccais-templates-layout">
          <div className="card ccais-template-list">
            <div className="section-title" style={{ marginTop: 0 }}>
              Gallery
            </div>
            <ul className="dashboard-list ccais-template-list-scroll">
              {templates.map((t) => (
                <li key={t.id} className="dashboard-list-item">
                  <button
                    type="button"
                    className={
                      t.id === selectedId
                        ? "ccais-template-pick active"
                        : "ccais-template-pick"
                    }
                    onClick={() => setSelectedId(t.id)}
                  >
                    <span className="dashboard-item-name">{t.name}</span>
                    <p className="dashboard-item-desc muted">{t.description}</p>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {selected && (
            <div className="card ccais-template-detail">
              <div className="spread ccais-template-detail-header">
                <div>
                  <h2 className="dashboard-title" style={{ fontSize: 20, margin: 0 }}>
                    {selected.name}
                  </h2>
                  <p className="muted" style={{ margin: "6px 0 0" }}>
                    {selected.description}
                  </p>
                </div>
                <span className="pill">{selected.key}</span>
              </div>

              <TemplatePreview document={selected.document} />

              <div className="ccais-fork-panel">
                <div className="section-title" style={{ marginTop: 0 }}>
                  Fork to
                </div>
                <div className="row gap" style={{ marginBottom: 10, flexWrap: "wrap" }}>
                  <label className="field" style={{ margin: 0, flex: 1, minWidth: 180 }}>
                    <span>Destination</span>
                    <select
                      value={target === "workspace" ? "workspace" : String(target)}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTarget(v === "workspace" ? "workspace" : Number(v));
                      }}
                    >
                      <option value="workspace">My workspace</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          Team: {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field" style={{ margin: 0, flex: 1, minWidth: 180 }}>
                    <span>Inbox</span>
                    <select
                      value={mailboxId}
                      onChange={(e) =>
                        setMailboxId(e.target.value ? Number(e.target.value) : "")
                      }
                    >
                      {mailboxes.length === 0 && <option value="">No inboxes</option>}
                      {mailboxes.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.email}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={!mailbox || mailboxes.length === 0}
                  onClick={fork}
                >
                  Fork template
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
