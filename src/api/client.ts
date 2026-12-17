import type {
  ClassificationTemplate,
  Flow,
  FlowDocument,
  FolderNode,
  LlmModels,
  MailboxCheck,
  MailboxSummary,
  MyMailboxes,
  NodeLog,
  NodeIoEntry,
  Preload,
  Principal,
  ReplyTemplate,
  RunDetail,
  RunResult,
  RunSummary,
  Team,
  Template,
  RagCollection,
} from "../types";

const BASE = (import.meta.env.VITE_API_BASE_URL as string) || "http://localhost:8000";
const TOKEN_KEY = "ccais_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

/**
 * Turn a FastAPI error `detail` into a readable string. Handles plain strings,
 * the connection-safety guard's structured shape ({ message, problems: [...] }),
 * FastAPI's 422 validation arrays ([{ msg }]), and falls back to null so the
 * caller can use a status-based default instead of dumping raw JSON.
 */
function formatErrorDetail(detail: unknown): string | null {
  if (detail == null) return null;
  if (typeof detail === "string") return detail.trim() || null;
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item) =>
        item && typeof item === "object"
          ? String(
              (item as Record<string, unknown>).message ??
                (item as Record<string, unknown>).msg ??
                ""
            )
          : String(item ?? "")
      )
      .filter(Boolean);
    return msgs.length ? msgs.join("; ") : null;
  }
  if (typeof detail === "object") {
    const d = detail as Record<string, unknown>;
    if (Array.isArray(d.problems)) {
      const msgs = d.problems
        .map((p) =>
          p && typeof p === "object" ? String((p as Record<string, unknown>).message ?? "") : ""
        )
        .filter(Boolean);
      const combined = [typeof d.message === "string" ? d.message : "", msgs.join("; ")]
        .filter(Boolean)
        .join(" ");
      if (combined) return combined;
    }
    if (typeof d.message === "string" && d.message.trim()) return d.message.trim();
    if (d.detail !== undefined) return formatErrorDetail(d.detail);
  }
  return null;
}

/** Best-effort readable message from a parsed error body, else the fallback. */
function errorMessageFrom(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    return (
      formatErrorDetail(b.detail) ?? formatErrorDetail(b.message) ?? formatErrorDetail(body) ?? fallback
    );
  }
  return formatErrorDetail(body) ?? fallback;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const resp = await fetch(`${BASE}${path}`, { ...options, headers });
  if (resp.status === 204) return undefined as T;
  const text = await resp.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!resp.ok) {
    throw new Error(errorMessageFrom(data, resp.statusText));
  }
  return data as T;
}

const emptyRunResult = (): RunResult => ({
  message_count: 0,
  messages: [],
  digest: null,
  rag_index: null,
  chat_responses: [],
  schedule: null,
  actions: [],
  node_log: [],
  node_io: {},
});

export interface DryRunStreamHandlers {
  onRunStart?: (data: { node_count: number; mailbox_email: string }) => void;
  onNodeStart?: (data: { node_id: string; node_type: string; branch_id?: string | null }) => void;
  onNodeDone?: (entry: NodeLog & { node_io?: NodeIoEntry }) => void;
  onComplete?: (data: { mailbox_email: string; dry_run: boolean; result: RunResult }) => void;
  onError?: (message: string) => void;
}

function dispatchSseEvent(
  event: string,
  data: unknown,
  handlers: DryRunStreamHandlers
): "complete" | "error" | null {
  switch (event) {
    case "run_start":
      handlers.onRunStart?.(data as { node_count: number; mailbox_email: string });
      return null;
    case "node_start":
      handlers.onNodeStart?.(data as { node_id: string; node_type: string });
      return null;
    case "node_done":
      handlers.onNodeDone?.(data as NodeLog);
      return null;
    case "complete":
      handlers.onComplete?.(
        data as { mailbox_email: string; dry_run: boolean; result: RunResult }
      );
      return "complete";
    case "error":
      handlers.onError?.((data as { message: string }).message || "Dry-run failed");
      return "error";
    default:
      return null;
  }
}

function parseSseBlock(block: string, handlers: DryRunStreamHandlers): "complete" | "error" | null {
  let event = "message";
  let dataLine = "";
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
  }
  if (!dataLine) return null;
  try {
    return dispatchSseEvent(event, JSON.parse(dataLine), handlers);
  } catch {
    return null;
  }
}

async function postSse(
  path: string,
  body: unknown,
  handlers: DryRunStreamHandlers
): Promise<void> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const resp = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const text = await resp.text();
    let parsed: unknown = text;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = text;
    }
    throw new Error(errorMessageFrom(parsed, resp.statusText || text || "Request failed"));
  }

  const reader = resp.body?.getReader();
  if (!reader) throw new Error("Streaming not supported by this browser.");

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let splitAt = buffer.indexOf("\n\n");
    while (splitAt >= 0) {
      const block = buffer.slice(0, splitAt);
      buffer = buffer.slice(splitAt + 2);
      const outcome = parseSseBlock(block, handlers);
      if (outcome === "complete" || outcome === "error") return;
      splitAt = buffer.indexOf("\n\n");
    }
  }

  if (buffer.trim()) {
    parseSseBlock(buffer, handlers);
  }
}

export const api = {
  login: (email: string, role: string, groups: string[] = []) =>
    request<{ token: string; email: string; role: string; name: string; groups: string[] }>(
      "/api/session/login",
      { method: "POST", body: JSON.stringify({ email, role, groups }) }
    ),
  whoami: () => request<Principal>("/api/session/whoami"),
  health: () =>
    request<{ graph_configured: boolean; owui_configured: boolean; litellm_configured?: boolean }>(
      "/api/health"
    ),

  listMailboxes: () => request<MailboxSummary[]>("/api/mailboxes"),
  myMailboxes: () => request<MyMailboxes>("/api/mailboxes/me"),
  checkMailbox: (email: string) =>
    request<MailboxCheck>(`/api/mailboxes/check?email=${encodeURIComponent(email)}`),
  sendMailboxVerification: (email: string) =>
    request<{
      email: string;
      sent: boolean;
      already_linked?: boolean;
      expires_in_seconds?: number;
    }>("/api/mailboxes/me/verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  addMailbox: (email: string, code?: string) =>
    request<MailboxSummary>("/api/mailboxes/me", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    }),
  removeMailbox: (mailboxId: number) =>
    request<void>(`/api/mailboxes/me/${mailboxId}`, { method: "DELETE" }),
  preloadMailbox: (mailboxId: number) =>
    request<Preload>(`/api/mailboxes/${mailboxId}/preload`),
  folderChildren: (mailboxId: number, parentId: string) =>
    request<FolderNode[]>(
      `/api/mailboxes/${mailboxId}/folders?parent_id=${encodeURIComponent(parentId)}`
    ),
  preload: (mailboxId?: number) =>
    request<Preload>(
      mailboxId != null ? `/api/mailboxes/me/preload?mailbox_id=${mailboxId}` : "/api/mailboxes/me/preload"
    ),

  listTemplates: () => request<Template[]>("/api/templates"),

  llmModels: () => request<LlmModels>("/api/llm/models"),

  listFlows: () => request<Flow[]>("/api/flows"),
  createFlow: (name: string, document: FlowDocument, mailbox_email?: string) =>
    request<Flow>("/api/flows", {
      method: "POST",
      body: JSON.stringify({ name, document, mailbox_email }),
    }),
  updateFlow: (id: number, patch: { name?: string; active?: boolean; document?: FlowDocument }) =>
    request<Flow>(`/api/flows/${id}`, { method: "PUT", body: JSON.stringify(patch) }),
  deleteFlow: (id: number) => request<void>(`/api/flows/${id}`, { method: "DELETE" }),

  listTeams: () => request<Team[]>("/api/teams"),
  getTeam: (teamId: number) => request<Team>(`/api/teams/${teamId}`),
  listTeamFlows: (teamId: number) => request<Flow[]>(`/api/teams/${teamId}/flows`),
  shareFlowToTeam: (teamId: number, flowId: number) =>
    request<Flow>(`/api/teams/${teamId}/flows/${flowId}`, { method: "POST" }),
  unshareFlowFromTeam: (teamId: number, flowId: number) =>
    request<void>(`/api/teams/${teamId}/flows/${flowId}`, { method: "DELETE" }),

  listRagCollections: () => request<RagCollection[]>("/api/rag/collections"),
  getRagCollection: (id: number) => request<RagCollection>(`/api/rag/collections/${id}`),
  deleteRagCollection: (id: number) =>
    request<void>(`/api/rag/collections/${id}`, { method: "DELETE" }),

  dryRun: (payload: { flow_id?: number; document?: FlowDocument; mailbox_email?: string }) =>
    request<{ mailbox_email: string; dry_run: boolean; result: RunResult }>(
      "/api/runs/dry-run",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  dryRunStream: (
    payload: { flow_id?: number; document?: FlowDocument; mailbox_email?: string },
    handlers: DryRunStreamHandlers
  ) => postSse("/api/runs/dry-run/stream", payload, handlers),

  listRuns: (flowId?: number) =>
    request<RunSummary[]>(flowId != null ? `/api/runs?flow_id=${flowId}` : "/api/runs"),
  getRun: (runId: number) => request<RunDetail>(`/api/runs/${runId}`),

  listReplyTemplates: () => request<ReplyTemplate[]>("/api/reply-templates"),
  createReplyTemplate: (name: string, body: string) =>
    request<ReplyTemplate>("/api/reply-templates", {
      method: "POST",
      body: JSON.stringify({ name, body }),
    }),
  updateReplyTemplate: (id: number, patch: { name?: string; body?: string }) =>
    request<ReplyTemplate>(`/api/reply-templates/${id}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  deleteReplyTemplate: (id: number) =>
    request<void>(`/api/reply-templates/${id}`, { method: "DELETE" }),

  listClassificationTemplates: () =>
    request<ClassificationTemplate[]>("/api/classification-templates"),
  createClassificationTemplate: (draft: { name: string; categories: string; rules: string }) =>
    request<ClassificationTemplate>("/api/classification-templates", {
      method: "POST",
      body: JSON.stringify(draft),
    }),
  updateClassificationTemplate: (
    id: number,
    patch: { name?: string; categories?: string; rules?: string }
  ) =>
    request<ClassificationTemplate>(`/api/classification-templates/${id}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  deleteClassificationTemplate: (id: number) =>
    request<void>(`/api/classification-templates/${id}`, { method: "DELETE" }),

  emptyRunResult,
};
