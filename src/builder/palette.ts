export type FieldType =
  | "text"
  | "email"
  | "number"
  | "select"
  | "textarea"
  | "model"
  | "replyTemplate"
  | "classificationTemplate"
  | "ragCollection"
  | "ragCollections";

export type NodeCategory = "Triggers" | "Flow Control" | "AI" | "Tools" | "Actions";

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  placeholder?: string;
  default?: unknown;
  showWhen?: { key: string; equals?: unknown; oneOf?: unknown[] };
}

export interface NodeKind {
  type: string;
  label: string;
  color: string;
  description: string;
  category: NodeCategory;
  fields: FieldDef[];
}

export const NODE_CATEGORIES: NodeCategory[] = [
  "Triggers",
  "Flow Control",
  "AI",
  "Tools",
  "Actions",
];

export const NODE_KINDS: NodeKind[] = [
  {
    type: "schedule",
    label: "Scheduler",
    color: "#d98e4a",
    category: "Triggers",
    description: "Run this flow automatically on a schedule (simulated)",
    fields: [
      {
        key: "frequency",
        label: "Frequency",
        type: "select",
        options: ["every_15_min", "hourly", "daily", "weekly"],
        default: "daily",
      },
      {
        key: "time",
        label: "Time (HH:MM)",
        type: "text",
        default: "08:00",
        placeholder: "08:00",
        showWhen: { key: "frequency", oneOf: ["daily", "weekly"] },
      },
      {
        key: "dayOfWeek",
        label: "Day of week",
        type: "select",
        options: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
        default: "Monday",
        showWhen: { key: "frequency", equals: "weekly" },
      },
    ],
  },
  {
    type: "trigger",
    label: "Trigger",
    color: "#8a9bb0",
    category: "Triggers",
    description: "Pull messages from a mailbox folder",
    fields: [
      { key: "folder", label: "Folder", type: "text", default: "Inbox", placeholder: "Inbox or GEMINI SORTING/OTHER" },
      { key: "maxMessages", label: "Max messages", type: "number", default: 15 },
    ],
  },
  {
    type: "filter",
    label: "Filter",
    color: "#8fae3c",
    category: "Flow Control",
    description: "Filter messages by sender, subject, or body keywords",
    fields: [
      {
        key: "fromContains",
        label: "From contains",
        type: "text",
        placeholder: "billing@acme.com, @agency.gov",
      },
      {
        key: "subjectKeywords",
        label: "Subject keywords",
        type: "text",
        placeholder: "invoice, urgent, follow up",
      },
      {
        key: "bodyKeywords",
        label: "Body keywords",
        type: "text",
        placeholder: "past due, refund",
      },
      {
        key: "hasAttachments",
        label: "Has attachments",
        type: "select",
        options: ["any", "yes", "no"],
        default: "any",
      },
      {
        key: "matchMode",
        label: "Message must match",
        type: "select",
        options: ["all", "any"],
        default: "all",
      },
      {
        key: "action",
        label: "Action on match",
        type: "select",
        options: ["keep", "exclude"],
        default: "keep",
      },
    ],
  },
  {
    type: "parallel",
    label: "Parallel",
    color: "#b0b0b0",
    category: "Flow Control",
    description: "Fork execution into concurrent branches (pair with Join)",
    fields: [
      {
        key: "branchCount",
        label: "Branch handles",
        type: "number",
        default: 2,
      },
    ],
  },
  {
    type: "join",
    label: "Join",
    color: "#909090",
    category: "Flow Control",
    description: "Wait for parallel branches and merge their results",
    fields: [
      {
        key: "inputCount",
        label: "Input handles",
        type: "number",
        default: 2,
      },
    ],
  },
  {
    type: "loop",
    label: "Loop",
    color: "#7a9eb8",
    category: "Flow Control",
    description: "Run the body path once per incoming item, then continue on done",
    fields: [
      {
        key: "maxIterations",
        label: "Max iterations",
        type: "number",
        default: 50,
      },
    ],
  },
  {
    type: "classify",
    label: "Classify",
    color: "#9a8fc8",
    category: "AI",
    description: "LLM categorization into a category set",
    fields: [
      {
        key: "categorySet",
        label: "Category set",
        type: "select",
        options: ["template", "custom"],
        default: "template",
      },
      {
        key: "templateId",
        label: "Classification template",
        type: "classificationTemplate",
        showWhen: { key: "categorySet", equals: "template" },
      },
      {
        key: "categories",
        label: "Custom categories (one per line)",
        type: "textarea",
        placeholder: "URGENT\nBILLING\nGENERAL",
        showWhen: { key: "categorySet", equals: "custom" },
      },
      {
        key: "rules",
        label: "Custom rules (optional)",
        type: "textarea",
        placeholder: "How to classify...",
        showWhen: { key: "categorySet", equals: "custom" },
      },
    ],
  },
  {
    type: "summarize",
    label: "Summarize",
    color: "#35c07f",
    category: "AI",
    description: "Build a daily digest of the messages",
    fields: [
      { key: "style", label: "Style", type: "select", options: ["mobile", "detailed"], default: "mobile" },
    ],
  },
  {
    type: "embed_rag",
    label: "Embed inbox (RAG)",
    color: "#4da8c7",
    category: "AI",
    description: "Embed mailbox messages into a persistent RAG collection",
    fields: [
      {
        key: "source",
        label: "Message source",
        type: "select",
        options: ["inbox", "upstream"],
        default: "inbox",
      },
      {
        key: "folder",
        label: "Folder",
        type: "text",
        default: "Inbox",
        placeholder: "Inbox or GEMINI SORTING/OTHER",
        showWhen: { key: "source", equals: "inbox" },
      },
      {
        key: "maxMessages",
        label: "Max messages",
        type: "number",
        default: 50,
        showWhen: { key: "source", equals: "inbox" },
      },
      {
        key: "collectionName",
        label: "Collection key",
        type: "text",
        default: "inbox",
        placeholder: "e.g. ace-support-inbox",
      },
      { key: "chunkSize", label: "Chunk size (chars)", type: "number", default: 512 },
      { key: "chunkOverlap", label: "Chunk overlap", type: "number", default: 64 },
    ],
  },
  {
    type: "llm_model",
    label: "Model",
    color: "#a0a0a0",
    category: "AI",
    description: "Pick an LLM and wire it into the AI hub model port",
    fields: [
      { key: "model", label: "Model", type: "model", placeholder: "Pick a model" },
    ],
  },
  {
    type: "ai",
    label: "AI hub",
    color: "#c75c9e",
    category: "AI",
    description: "Wire a model and tools; pick RAG collections in config",
    fields: [
      { key: "model", label: "Fallback model", type: "model", placeholder: "Or wire a Model node" },
      {
        key: "systemPrompt",
        label: "System prompt (optional)",
        type: "textarea",
        placeholder: "You are a helpful email assistant...",
      },
      {
        key: "prompt",
        label: "Prompt",
        type: "textarea",
        placeholder: "e.g. Which of these emails need a reply today?",
      },
      {
        key: "collectionIds",
        label: "RAG collections (up to 2)",
        type: "ragCollections",
      },
      { key: "topK", label: "RAG top-k", type: "number", default: 5 },
      {
        key: "includeMessages",
        label: "Include run messages",
        type: "select",
        options: ["yes", "no"],
        default: "yes",
      },
      {
        key: "enableTools",
        label: "Enable wired tools",
        type: "select",
        options: ["yes", "no"],
        default: "yes",
      },
    ],
  },
  {
    type: "chat_bot",
    label: "Chat bot",
    color: "#9a7a8e",
    category: "AI",
    description: "Simple chat against the run context - use AI hub for RAG and tools",
    fields: [
      { key: "model", label: "Model", type: "model", placeholder: "Pick a model" },
      {
        key: "systemPrompt",
        label: "System prompt (optional)",
        type: "textarea",
        placeholder: "You are a helpful email assistant...",
      },
      {
        key: "prompt",
        label: "Prompt",
        type: "textarea",
        placeholder: "e.g. Which of these emails need a reply today?",
      },
      {
        key: "contextSource",
        label: "Context",
        type: "select",
        options: ["messages", "digest", "none"],
        default: "messages",
      },
    ],
  },
  {
    type: "tool_mailbox_search",
    label: "Tool: mailbox search",
    color: "#6b8f71",
    category: "Tools",
    description: "Wire into AI hub tools handle - search mailbox by keyword",
    fields: [],
  },
  {
    type: "tool_get_message",
    label: "Tool: get message",
    color: "#6b8f71",
    category: "Tools",
    description: "Wire into AI hub tools handle - fetch a message by id",
    fields: [],
  },
  {
    type: "tool_list_folders",
    label: "Tool: list folders",
    color: "#6b8f71",
    category: "Tools",
    description: "Wire into AI hub tools handle - list mailbox folders",
    fields: [],
  },
  {
    type: "file",
    label: "File (simulated)",
    color: "#e2b23c",
    category: "Actions",
    description: "Would move each message to a folder",
    fields: [
      { key: "parent", label: "Parent folder", type: "text", default: "GEMINI SORTING" },
    ],
  },
  {
    type: "reply",
    label: "Reply (simulated)",
    color: "#e2604c",
    category: "Actions",
    description: "Would send a templated auto-reply",
    fields: [
      {
        key: "source",
        label: "Reply body",
        type: "select",
        options: ["template", "custom"],
        default: "template",
      },
      {
        key: "templateId",
        label: "Saved template",
        type: "replyTemplate",
        showWhen: { key: "source", equals: "template" },
      },
      {
        key: "body",
        label: "Custom reply body",
        type: "textarea",
        placeholder: "Hi,\n\nThanks for reaching out - we'll follow up shortly.",
        showWhen: { key: "source", equals: "custom" },
      },
    ],
  },
  {
    type: "forward_email",
    label: "Forward Email",
    color: "#e28c4c",
    category: "Actions",
    description: "Forward incoming emails to a target address",
    fields: [
      {
        key: "targetEmail",
        label: "Target email address",
        type: "email",
        placeholder: "recipient@example.com",
      },
    ],
  },
];

export const NODE_KIND_BY_TYPE: Record<string, NodeKind> = Object.fromEntries(
  NODE_KINDS.map((k) => [k.type, k])
);
if (NODE_KIND_BY_TYPE["forward_email"]) {
  NODE_KIND_BY_TYPE["forward"] = { ...NODE_KIND_BY_TYPE["forward_email"], type: "forward" };
}

export function defaultConfigFor(type: string): Record<string, unknown> {
  const kind = NODE_KIND_BY_TYPE[type];
  if (!kind) return {};
  const cfg: Record<string, unknown> = {};
  for (const f of kind.fields) {
    if (f.default !== undefined) cfg[f.key] = f.default;
  }
  return cfg;
}

export function clampHandleCount(value: unknown, fallback = 2): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(6, Math.max(2, Math.round(n)));
}
