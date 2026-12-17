/**
 * Connection rules — Phase 1 (local, pairwise) of the flow connection-safety system.
 *
 * The rule *data* (which handle carries which port type, and cardinality) lives
 * in `connectionSpec.json`, the single shared source of truth mirrored into the
 * backend (email-api `app/engine/connection_spec.json`). This module only
 * interprets that spec and implements the pairwise `canConnect` logic; the
 * whole-graph validator (`validateFlow.ts`) and the backend guard read the same
 * spec, so port rules are defined in exactly one place.
 *
 * Model:
 *   - Every handle has a `PortType`. A connection is legal only when the source
 *     port type matches the target port type ("control only talks to control,
 *     data only talks to matching data").
 *   - `control` = the message pipeline / execution order (left `in` / right `out`).
 *   - `model` / `tool` = data-binding ports wired into an AI hub (bottom ports).
 */
import { NODE_KIND_BY_TYPE } from "./palette";
import spec from "./connectionSpec.json";

export type PortType = "control" | "model" | "tool";

interface PortDef {
  /** Matches the React Flow handle id (null = the node's default/unnamed handle). */
  match: (handleId: string | null) => boolean;
  portType: PortType;
  /** Max edges allowed into this target port. Omitted = unlimited. */
  maxEdges?: number;
}

interface NodePorts {
  sources: PortDef[];
  targets: PortDef[];
}

/** Minimal structural shapes so this module doesn't depend on React Flow types. */
export interface RuleNode {
  id: string;
  type?: string;
}
export interface RuleEdge {
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}
export interface RuleConnection {
  source: string | null;
  target: string | null;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

// --- Spec interpretation --------------------------------------------------

interface RawMatch {
  type: string;
  value?: string;
  values?: string[];
}
interface RawPort {
  match: RawMatch;
  portType: string;
  maxEdges?: number;
}
interface RawNode {
  sources: RawPort[];
  targets: RawPort[];
}
interface SpecFile {
  nodes: Record<string, RawNode>;
}

function toMatcher(d: RawMatch): (handleId: string | null) => boolean {
  switch (d.type) {
    case "eq":
      return (h) => h === d.value;
    case "prefix":
      return (h) => typeof h === "string" && !!d.value && h.startsWith(d.value);
    case "oneOf":
      return (h) => h != null && Array.isArray(d.values) && d.values.includes(h);
    case "null":
    default:
      return (h) => h == null || h === "";
  }
}

function buildPorts(raw: RawNode): NodePorts {
  const build = (ports: RawPort[]): PortDef[] =>
    ports.map((p) => ({
      match: toMatcher(p.match),
      portType: p.portType as PortType,
      maxEdges: p.maxEdges,
    }));
  return { sources: build(raw.sources), targets: build(raw.targets) };
}

const RAW_NODES = (spec as SpecFile).nodes;
const NODE_PORTS: Record<string, NodePorts> = Object.fromEntries(
  Object.entries(RAW_NODES).map(([type, raw]) => [type, buildPorts(raw)])
);
const DEFAULT_PORTS: NodePorts = NODE_PORTS._default;

export function portsForType(type: string | undefined): NodePorts {
  if (type && NODE_PORTS[type]) return NODE_PORTS[type];
  return DEFAULT_PORTS;
}

/** Port type of a source handle, or null if the handle isn't a valid output. */
export function sourcePortType(type: string | undefined, handleId: string | null): PortType | null {
  return portsForType(type).sources.find((p) => p.match(handleId))?.portType ?? null;
}

/** Target port spec for a handle, or null if the handle isn't a valid input. */
export function targetPortSpec(
  type: string | undefined,
  handleId: string | null
): { portType: PortType; maxEdges?: number } | null {
  const port = portsForType(type).targets.find((p) => p.match(handleId));
  return port ? { portType: port.portType, maxEdges: port.maxEdges } : null;
}

/**
 * Does this node type expose at least one port of `portType` on the given side?
 * Used to highlight compatible drop targets while dragging a connection.
 */
export function nodeHasPortOfType(
  type: string | undefined,
  portType: PortType,
  side: "source" | "target"
): boolean {
  const ports = side === "source" ? portsForType(type).sources : portsForType(type).targets;
  return ports.some((p) => p.portType === portType);
}

function labelFor(type: string | undefined): string {
  return (type && NODE_KIND_BY_TYPE[type]?.label) || type || "This node";
}

function isControlEdge(edge: RuleEdge, nodes: RuleNode[]): boolean {
  const tgt = nodes.find((n) => n.id === edge.target);
  const port = portsForType(tgt?.type).targets.find((p) => p.match(edge.targetHandle ?? null));
  return port?.portType === "control";
}

/** Would adding source -> target create a cycle among control-flow edges? */
function createsControlCycle(
  source: string,
  target: string,
  edges: RuleEdge[],
  nodes: RuleNode[]
): boolean {
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (!isControlEdge(e, nodes)) continue;
    const list = adj.get(e.source) ?? [];
    list.push(e.target);
    adj.set(e.source, list);
  }
  // A cycle forms iff `target` can already reach `source`.
  const stack = [target];
  const seen = new Set<string>();
  while (stack.length) {
    const node = stack.pop() as string;
    if (node === source) return true;
    if (seen.has(node)) continue;
    seen.add(node);
    for (const next of adj.get(node) ?? []) stack.push(next);
  }
  return false;
}

/**
 * Returns a human-readable reason the connection is invalid, or null if it's OK.
 * Kept separate from `canConnect` so the reason can drive UI feedback later.
 */
export function connectionProblem(
  c: RuleConnection,
  nodes: RuleNode[],
  edges: RuleEdge[]
): string | null {
  if (!c.source || !c.target) return "Incomplete connection.";
  if (c.source === c.target) return "A node can't connect to itself.";

  const srcNode = nodes.find((n) => n.id === c.source);
  const tgtNode = nodes.find((n) => n.id === c.target);
  if (!srcNode || !tgtNode) return "Unknown node.";

  const srcPort = portsForType(srcNode.type).sources.find((p) => p.match(c.sourceHandle ?? null));
  if (!srcPort) return `${labelFor(srcNode.type)} can't start a connection from here.`;

  const tgtPort = portsForType(tgtNode.type).targets.find((p) => p.match(c.targetHandle ?? null));
  if (!tgtPort) return `${labelFor(tgtNode.type)} doesn't accept an incoming connection here.`;

  if (srcPort.portType !== tgtPort.portType) {
    return `A ${srcPort.portType} output can't connect to a ${tgtPort.portType} input.`;
  }

  if (tgtPort.maxEdges != null) {
    const used = edges.filter(
      (e) => e.target === c.target && (e.targetHandle ?? null) === (c.targetHandle ?? null)
    ).length;
    if (used >= tgtPort.maxEdges) {
      return `This input already has its maximum of ${tgtPort.maxEdges} connection${
        tgtPort.maxEdges > 1 ? "s" : ""
      }.`;
    }
  }

  if (
    srcPort.portType === "control" &&
    tgtPort.portType === "control" &&
    createsControlCycle(c.source, c.target, edges, nodes)
  ) {
    return "That connection would create a loop in the flow.";
  }

  return null;
}

export function canConnect(c: RuleConnection, nodes: RuleNode[], edges: RuleEdge[]): boolean {
  return connectionProblem(c, nodes, edges) === null;
}
