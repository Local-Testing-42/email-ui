export type Role = "user" | "admin";

export interface Principal {
  email: string;
  role: Role;
  name: string;
  groups: string[];
}

export interface FlowDocument {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface FlowNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: { label?: string; config?: Record<string, unknown> };
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

export interface Template {
  id: number;
  key: string;
  name: string;
  description: string;
  document: FlowDocument;
}

export interface Flow {
  id: number;
  name: string;
  active: boolean;
  mailbox_id: number;
  mailbox_email: string;
  owner_email?: string | null;
  document: FlowDocument;
  updated_at: string;
  shared_by_email?: string;
}

export interface TeamMemberSummary {
  email: string;
  joined_at: string;
}

export interface Team {
  id: number;
  key: string;
  name: string;
  description: string;
  member_count: number;
  members: TeamMemberSummary[];
  flow_count: number;
  created_at: string;
}

export interface NodeIoEntry {
  input: unknown;
  output: unknown;
  status: string;
  detail: string;
  branch_id?: string;
}

export interface MailboxSummary {
  id: number;
  email: string;
  display_name: string;
  integrated: boolean;
  tenant_id: number;
}

export interface MyMailboxes {
  mailboxes: MailboxSummary[];
  primary_mailbox_id: number | null;
}

export interface MailboxCheck {
  email: string;
  exists: boolean;
  integrated: boolean;
  already_linked: boolean;
  display_name: string | null;
  requires_verification: boolean;
  detail: string | null;
}

export interface FolderNode {
  id: string;
  name: string;
  total: number;
  unread: number;
  has_children?: boolean;
  children: FolderNode[];
}

export interface Preload {
  mailbox_id: number;
  email: string;
  display_name: string;
  inbox: { totalItemCount: number; unreadItemCount: number };
  folders: FolderNode[];
}

export interface RunMessage {
  id: string;
  subject: string;
  from: string;
  received_at: string;
  category: string | null;
  confidence: number | null;
  rationale: string | null;
}

export interface RunAction {
  type: string;
  simulated: boolean;
  message_id: string;
  subject: string;
  detail: string;
}

export interface NodeLog {
  node: string;
  type: string;
  status: string;
  detail: string;
}

export interface RagIndex {
  collection: string;
  mailbox: string;
  folder: string;
  message_count: number;
  chunk_count: number;
  chunk_size: number;
  simulated: boolean;
}

export interface ScheduleInfo {
  frequency: string;
  time: string | null;
  day_of_week: string | null;
  description: string;
  simulated: boolean;
}

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost?: number;
}

export interface ChatResponse {
  node: string;
  model: string;
  prompt: string;
  response: string;
  usage?: TokenUsage;
  collection_ids?: number[];
  tools?: string[];
}

export interface LlmModels {
  configured: boolean;
  models: string[];
  default_model: string;
}

export type NodeRunStatus = "running" | "ok" | "error" | "skipped";

export interface RunResult {
  message_count: number;
  messages: RunMessage[];
  digest: string | null;
  rag_index: RagIndex | null;
  chat_responses: ChatResponse[];
  schedule: ScheduleInfo | null;
  actions: RunAction[];
  node_log: NodeLog[];
  node_io?: Record<string, NodeIoEntry>;
  parallel?: { forks: Array<{ parallel_node_id: string; branch_ids: string[]; join_node_id?: string }> } | null;
  loop?: {
    runs: Array<{
      loop_node_id: string;
      source: string;
      iterations: number;
    }>;
  } | null;
  error?: string;
}

export interface RunSummary {
  id: number;
  flow_id: number;
  flow_name: string;
  mailbox_email: string;
  status: string;
  dry_run: boolean;
  created_at: string;
  message_count: number;
}

export interface RunDetail extends RunSummary {
  result: Partial<RunResult>;
}

export interface ReplyTemplate {
  id: number;
  name: string;
  body: string;
  updated_at: string;
}

export interface ClassificationTemplate {
  id: number;
  name: string;
  categories: string;
  rules: string;
  updated_at: string;
}

export interface RagCollection {
  id: number;
  key: string;
  name: string;
  description: string;
  mailbox_id: number;
  mailbox_email: string;
  owner_email: string;
  embedding_model: string;
  dimensions: number;
  chunk_size: number;
  chunk_overlap: number;
  chunk_count: number;
  created_at: string;
  updated_at: string;
}

