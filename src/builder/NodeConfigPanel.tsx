import { useEffect, useState } from "react";
import type { Node } from "reactflow";
import { api } from "../api/client";
import { Button } from "../components/ui";
import type { LlmModels, MailboxSummary, NodeIoEntry, RagCollection } from "../types";
import { NODE_KIND_BY_TYPE } from "./palette";
import type { FieldDef } from "./palette";

interface Props {
  node: Node | null;
  onChange: (nodeId: string, patch: { label?: string; config?: Record<string, unknown> }) => void;
  onDelete: (nodeId: string) => void;
  nodeIo?: NodeIoEntry | null;
}

function fieldVisible(field: FieldDef, config: Record<string, unknown>): boolean {
  if (!field.showWhen) return true;
  const current = config[field.showWhen.key];
  if (field.showWhen.oneOf) return field.showWhen.oneOf.includes(current);
  return current === field.showWhen.equals;
}

function IoSection({ title, value }: { title: string; value: unknown }) {
  return (
    <details className="node-io-block" open>
      <summary>{title}</summary>
      <pre className="node-io-pre">{JSON.stringify(value ?? null, null, 2)}</pre>
    </details>
  );
}

let modelsCache: Promise<LlmModels> | null = null;
function fetchModels(): Promise<LlmModels> {
  if (!modelsCache) {
    modelsCache = api.llmModels().catch((e) => {
      modelsCache = null;
      throw e;
    });
  }
  return modelsCache;
}

function ModelField({
  field,
  value,
  onSet,
}: {
  field: FieldDef;
  value: unknown;
  onSet: (value: string) => void;
}) {
  const [models, setModels] = useState<LlmModels | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchModels()
      .then((m) => alive && setModels(m))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  const selected = String(value ?? "");

  if (error || (models && !models.configured)) {
    return (
      <label className="field">
        <span>{field.label}</span>
        <input
          value={selected}
          placeholder="Model name (LiteLLM not reachable)"
          onChange={(e) => onSet(e.target.value)}
        />
        <span className="muted" style={{ fontSize: 11 }}>
          {error ?? "LiteLLM is not configured on the API."}
        </span>
      </label>
    );
  }

  return (
    <label className="field">
      <span>{field.label}</span>
      <select value={selected} onChange={(e) => onSet(e.target.value)} disabled={!models}>
        <option value="">
          {!models
            ? "Loading models…"
            : models.default_model
              ? `Default (${models.default_model})`
              : "Pick a model"}
        </option>
        {(models?.models ?? []).map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
    </label>
  );
}

function TemplatePickerField({
  field,
  value,
  onSet,
  fetchOptions,
}: {
  field: FieldDef;
  value: unknown;
  onSet: (value: string) => void;
  fetchOptions: () => Promise<{ id: number; name: string }[]>;
}) {
  const [options, setOptions] = useState<{ id: number; name: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchOptions()
      .then((t) => alive && setOptions(t))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [fetchOptions]);

  const selected = String(value ?? "");

  return (
    <label className="field">
      <span>{field.label}</span>
      <select value={selected} onChange={(e) => onSet(e.target.value)} disabled={!options}>
        <option value="">
          {!options ? "Loading templates…" : options.length === 0 ? "No templates yet" : "Pick a template"}
        </option>
        {(options ?? []).map((t) => (
          <option key={t.id} value={String(t.id)}>{t.name}</option>
        ))}
      </select>
      {error && (
        <span className="muted" style={{ fontSize: 11 }}>{error}</span>
      )}
      {options && options.length === 0 && !error && (
        <span className="muted" style={{ fontSize: 11 }}>
          Create templates under Flows → Templates.
        </span>
      )}
    </label>
  );
}

function RagCollectionField({
  field,
  value,
  onSet,
}: {
  field: FieldDef;
  value: unknown;
  onSet: (value: string) => void;
}) {
  const [options, setOptions] = useState<RagCollection[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .listRagCollections()
      .then((t) => alive && setOptions(t))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  const selected = String(value ?? "");

  return (
    <label className="field">
      <span>{field.label}</span>
      <select value={selected} onChange={(e) => onSet(e.target.value)} disabled={!options}>
        <option value="">
          {!options
            ? "Loading collections…"
            : options.length === 0
              ? "No collections yet"
              : "Pick a collection"}
        </option>
        {(options ?? []).map((c) => (
          <option key={c.id} value={String(c.id)}>
            {c.name} ({c.chunk_count} chunks)
          </option>
        ))}
      </select>
      {error && <span className="muted" style={{ fontSize: 11 }}>{error}</span>}
    </label>
  );
}

const MAX_RAG_COLLECTIONS = 2;

function parseCollectionIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v)).filter(Boolean);
  }
  if (value !== undefined && value !== null && value !== "" && value !== "none") {
    return [String(value)];
  }
  return [];
}

function RagCollectionsField({
  field,
  value,
  onSet,
}: {
  field: FieldDef;
  value: unknown;
  onSet: (value: string[]) => void;
}) {
  const [options, setOptions] = useState<RagCollection[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .listRagCollections()
      .then((t) => alive && setOptions(t))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  const selected = parseCollectionIds(value);

  const toggle = (id: string) => {
    if (selected.includes(id)) {
      onSet(selected.filter((x) => x !== id));
      return;
    }
    if (selected.length >= MAX_RAG_COLLECTIONS) return;
    onSet([...selected, id]);
  };

  return (
    <div className="field">
      <span>{field.label}</span>
      {!options ? (
        <p className="muted" style={{ fontSize: 11, margin: "6px 0 0" }}>Loading collections…</p>
      ) : options.length === 0 ? (
        <p className="muted" style={{ fontSize: 11, margin: "6px 0 0" }}>
          No collections yet - build one with Embed inbox, or under Templates → RAG.
        </p>
      ) : (
        <div className="group-chips" style={{ marginTop: 6 }}>
          {options.map((c) => {
            const id = String(c.id);
            const active = selected.includes(id);
            const disabled = !active && selected.length >= MAX_RAG_COLLECTIONS;
            return (
              <button
                key={c.id}
                type="button"
                className={active ? "group-chip active" : "group-chip"}
                disabled={disabled}
                onClick={() => toggle(id)}
                title={disabled ? `Select up to ${MAX_RAG_COLLECTIONS}` : c.name}
              >
                {c.name}
                <span className="muted" style={{ fontSize: 10 }}>
                  {c.chunk_count}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {error && <span className="muted" style={{ fontSize: 11 }}>{error}</span>}
      {selected.length > 0 && (
        <span className="muted" style={{ fontSize: 11 }}>
          {selected.length}/{MAX_RAG_COLLECTIONS} selected
        </span>
      )}
    </div>
  );
}

let mailboxesCache: Promise<MailboxSummary[]> | null = null;
function fetchMailboxes(): Promise<MailboxSummary[]> {
  if (!mailboxesCache) {
    mailboxesCache = api
      .myMailboxes()
      .then((res) => res?.mailboxes ?? [])
      .catch(() =>
        api
          .listMailboxes()
          .then((res) => (Array.isArray(res) ? res : []))
          .catch(() => [])
      );
  }
  return mailboxesCache;
}

function ForwardTargetEmailField({
  field,
  value,
  onSet,
}: {
  field: FieldDef;
  value: unknown;
  onSet: (value: string) => void;
}) {
  const [mailboxes, setMailboxes] = useState<MailboxSummary[]>([]);

  useEffect(() => {
    let alive = true;
    fetchMailboxes().then((list) => {
      if (alive) setMailboxes(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  const sanitizeEmail = (raw: string) => {
    // Client-side XSS and header injection sanitization:
    // Strip HTML/script tags and contents, quotes, control characters, CRLF, colons, and whitespace
    return raw
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]*>/g, "")
      .replace(/[:<>"'`;()\\/\r\n\t\s]/g, "")
      .trim();
  };

  const current = String(value ?? "");

  return (
    <label className="field">
      <span>{field.label}</span>
      <input
        type="email"
        name="targetEmail"
        id="targetEmail"
        data-testid="forward-target-email-input"
        aria-label={field.label}
        list="forward-target-mailboxes"
        value={current}
        placeholder={field.placeholder || "recipient@example.com"}
        onChange={(e) => onSet(sanitizeEmail(e.target.value))}
      />
      <datalist id="forward-target-mailboxes">
        {mailboxes.map((m) => (
          <option key={m.id || m.email} value={m.email}>
            {m.display_name ? `${m.display_name} (${m.email})` : m.email}
          </option>
        ))}
      </datalist>
      <select
        aria-label="Select target mailbox"
        data-testid="forward-target-email-select"
        value={mailboxes.some((m) => m.email.toLowerCase() === current.toLowerCase()) ? current : ""}
        onChange={(e) => {
          if (e.target.value) {
            onSet(sanitizeEmail(e.target.value));
          }
        }}
        style={{ marginTop: 4 }}
      >
        <option value="">Or select from linked mailboxes…</option>
        {mailboxes.map((m) => (
          <option key={m.id || m.email} value={m.email}>
            {m.display_name ? `${m.display_name} (${m.email})` : m.email}
          </option>
        ))}
      </select>
    </label>
  );
}

export function NodeConfigPanel({ node, onChange, onDelete, nodeIo }: Props) {
  if (!node) {
    return (
      <div className="card config-panel">
        <div className="section-title">Configuration</div>
        <p className="muted">Select a node to edit its settings.</p>
      </div>
    );
  }

  const kind = NODE_KIND_BY_TYPE[node.type ?? ""];
  const config = ((node.data?.config as Record<string, unknown>) || {});
  const label = (node.data?.label as string) || kind?.label || node.type || "";

  const setConfig = (key: string, value: unknown) =>
    onChange(node.id, { config: { ...config, [key]: value } });

  return (
    <div className="card config-panel">
      <div className="spread">
        <div className="section-title" style={{ margin: 0 }}>{kind?.label ?? node.type}</div>
        <Button variant="danger" size="sm" onClick={() => onDelete(node.id)}>
          Delete
        </Button>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>{kind?.description}</p>

      <label className="field">
        <span>Label</span>
        <input value={label} onChange={(e) => onChange(node.id, { label: e.target.value })} />
      </label>

      {(kind?.fields ?? []).filter((f) => fieldVisible(f, config)).map((f) => {
        const val = config[f.key];
        if (f.type === "model") {
          return (
            <ModelField key={f.key} field={f} value={val} onSet={(v) => setConfig(f.key, v)} />
          );
        }
        if (f.type === "ragCollection") {
          return (
            <RagCollectionField
              key={f.key}
              field={f}
              value={val}
              onSet={(v) => setConfig(f.key, v)}
            />
          );
        }
        if (f.type === "ragCollections") {
          return (
            <RagCollectionsField
              key={f.key}
              field={f}
              value={val ?? config.collectionId}
              onSet={(v) => setConfig(f.key, v)}
            />
          );
        }
        if (f.type === "email") {
          return (
            <ForwardTargetEmailField
              key={f.key}
              field={f}
              value={val ?? config.to ?? config.target_email ?? config.recipient}
              onSet={(v) => setConfig(f.key, v)}
            />
          );
        }
        if (f.type === "replyTemplate" || f.type === "classificationTemplate") {
          return (
            <TemplatePickerField
              key={f.key}
              field={f}
              value={val}
              onSet={(v) => setConfig(f.key, v)}
              fetchOptions={
                f.type === "replyTemplate"
                  ? api.listReplyTemplates
                  : api.listClassificationTemplates
              }
            />
          );
        }
        if (f.type === "select") {
          return (
            <label className="field" key={f.key}>
              <span>{f.label}</span>
              <select value={String(val ?? "")} onChange={(e) => setConfig(f.key, e.target.value)}>
                {(f.options ?? []).map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </label>
          );
        }
        if (f.type === "textarea") {
          return (
            <label className="field" key={f.key}>
              <span>{f.label}</span>
              <textarea
                value={String(val ?? "")}
                placeholder={f.placeholder}
                onChange={(e) => setConfig(f.key, e.target.value)}
              />
            </label>
          );
        }
        return (
          <label className="field" key={f.key}>
            <span>{f.label}</span>
            <input
              type={f.type === "number" ? "number" : "text"}
              value={val === undefined || val === null ? "" : String(val)}
              placeholder={f.placeholder}
              onChange={(e) =>
                setConfig(f.key, f.type === "number" ? Number(e.target.value) : e.target.value)
              }
            />
          </label>
        );
      })}

      {nodeIo ? (
        <>
          <IoSection title="Input" value={nodeIo.input} />
          <IoSection title="Output" value={nodeIo.output} />
          {nodeIo.detail && (
            <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
              {nodeIo.status}: {nodeIo.detail}
            </p>
          )}
        </>
      ) : (
        <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>
          Run a dry-run to inspect this node&apos;s input and output.
        </p>
      )}
    </div>
  );
}
