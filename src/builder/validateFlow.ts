/**
 * validateFlow — Phase 2 of the connection-safety system: whole-graph checks
 * that a single connection can't see. Runs on the current document and returns a
 * list of problems used to gate Save/Run (errors) and to advise the user
 * (warnings).
 *
 * Layer A (connectionRules.ts) prevents most bad edges from being drawn at all;
 * this layer catches graph-level issues and also re-checks documents that were
 * loaded from storage (which predate the live rules).
 *
 * Product decisions encoded here:
 *   - Uncontrolled control fan-in       -> warning (defined merge order).
 *   - Multiple triggers                 -> allowed (union of sources), no flag.
 *   - Action (file/reply) before classify -> warning only.
 *   - Nesting                           -> same-kind nesting (parallel-in-parallel,
 *     loop-in-loop) is a hard error; overall fan/iteration budget is a warning.
 */
import type { FlowDocument } from "../types";
import { clampHandleCount } from "./palette";
import { sourcePortType, targetPortSpec } from "./connectionRules";

export type Severity = "error" | "warning";

export interface FlowProblem {
  severity: Severity;
  code: string;
  message: string;
  nodeIds: string[];
}

/** Global budgets — the "set amount" cap so a flow can't become a resource hog. */
const MAX_TOTAL_BRANCHES = 8;
const MAX_TOTAL_LOOP_ITERATIONS = 200;

const TRIGGER_TYPES = new Set(["trigger", "schedule"]);
/** Resource nodes attach via data ports and never sit in the control pipeline. */
const DATA_ONLY_TYPES = new Set([
  "llm_model",
  "tool_mailbox_search",
  "tool_get_message",
  "tool_list_folders",
]);

interface Ctx {
  ids: string[];
  typeOf: Map<string, string>;
  configOf: Map<string, Record<string, unknown>>;
  controlAdj: Map<string, string[]>;
  controlRev: Map<string, string[]>;
  controlInCount: Map<string, number>;
  /** control out-edges keyed by source, carrying the source handle. */
  controlOut: Map<string, { to: string; handle: string | null }[]>;
  dataInHandles: Map<string, Set<string>>; // node -> set of connected data target handles
}

function pushMap<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key) ?? [];
  list.push(value);
  map.set(key, list);
}

function build(doc: FlowDocument): Ctx {
  const typeOf = new Map<string, string>();
  const configOf = new Map<string, Record<string, unknown>>();
  for (const n of doc.nodes) {
    typeOf.set(n.id, n.type);
    configOf.set(n.id, (n.data?.config as Record<string, unknown>) ?? {});
  }

  const controlAdj = new Map<string, string[]>();
  const controlRev = new Map<string, string[]>();
  const controlInCount = new Map<string, number>();
  const controlOut = new Map<string, { to: string; handle: string | null }[]>();
  const dataInHandles = new Map<string, Set<string>>();

  for (const e of doc.edges) {
    if (!typeOf.has(e.source) || !typeOf.has(e.target)) continue;
    const sType = typeOf.get(e.source);
    const tType = typeOf.get(e.target);
    const sPort = sourcePortType(sType, e.sourceHandle ?? null);
    const tSpec = targetPortSpec(tType, e.targetHandle ?? null);
    const isControl = sPort === "control" && tSpec?.portType === "control";
    if (isControl) {
      pushMap(controlAdj, e.source, e.target);
      pushMap(controlRev, e.target, e.source);
      pushMap(controlOut, e.source, { to: e.target, handle: e.sourceHandle ?? null });
      controlInCount.set(e.target, (controlInCount.get(e.target) ?? 0) + 1);
    } else if (tSpec && sPort === tSpec.portType) {
      const set = dataInHandles.get(e.target) ?? new Set<string>();
      set.add(e.targetHandle ?? "");
      dataInHandles.set(e.target, set);
    }
  }

  return {
    ids: doc.nodes.map((n) => n.id),
    typeOf,
    configOf,
    controlAdj,
    controlRev,
    controlInCount,
    controlOut,
    dataInHandles,
  };
}

function reach(starts: string[], adj: Map<string, string[]>): Set<string> {
  const seen = new Set<string>();
  const stack = [...starts];
  while (stack.length) {
    const n = stack.pop() as string;
    if (seen.has(n)) continue;
    seen.add(n);
    for (const m of adj.get(n) ?? []) stack.push(m);
  }
  return seen;
}

/** BFS forward from `starts`, collecting nodes until `stop(nodeId)` is true. */
function collectUntil(
  starts: string[],
  adj: Map<string, string[]>,
  stop: (id: string) => boolean
): Set<string> {
  const seen = new Set<string>();
  const queue = [...starts];
  while (queue.length) {
    const n = queue.shift() as string;
    if (seen.has(n) || stop(n)) continue;
    seen.add(n);
    for (const m of adj.get(n) ?? []) if (!seen.has(m)) queue.push(m);
  }
  return seen;
}

/** Returns the nodes of one control-flow cycle, or [] if the graph is acyclic. */
function findCycle(ctx: Ctx): string[] {
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  const parent = new Map<string, string>();
  for (const id of ctx.ids) color.set(id, WHITE);

  const dfs = (start: string): string[] => {
    const stack: string[] = [start];
    while (stack.length) {
      const n = stack[stack.length - 1];
      if (color.get(n) === WHITE) color.set(n, GRAY);
      let pushed = false;
      for (const m of ctx.controlAdj.get(n) ?? []) {
        if (color.get(m) === WHITE) {
          parent.set(m, n);
          stack.push(m);
          pushed = true;
          break;
        }
        if (color.get(m) === GRAY) {
          // back edge n -> m: reconstruct m ... n
          const cycle = [n];
          let cur = n;
          while (cur !== m && parent.has(cur)) {
            cur = parent.get(cur) as string;
            cycle.push(cur);
          }
          return cycle.reverse();
        }
      }
      if (!pushed) {
        color.set(n, BLACK);
        stack.pop();
      }
    }
    return [];
  };

  for (const id of ctx.ids) {
    if (color.get(id) === WHITE) {
      const cycle = dfs(id);
      if (cycle.length) return cycle;
    }
  }
  return [];
}

/**
 * Node ids that belong to the Parallel/Loop scope opened by `nodeId` (including
 * the node itself and its closing Join). Empty for non-scope nodes. Used to
 * highlight a scope when its Parallel/Loop is selected.
 */
export function scopeMemberIds(doc: FlowDocument, nodeId: string): string[] {
  if (!doc.nodes.length) return [];
  const ctx = build(doc);
  const type = ctx.typeOf.get(nodeId);
  if (type === "parallel") {
    const branchStarts = (ctx.controlOut.get(nodeId) ?? []).map((c) => c.to);
    const interior = collectUntil(
      branchStarts,
      ctx.controlAdj,
      (id) => id === nodeId || ctx.typeOf.get(id) === "join"
    );
    const members = new Set<string>([nodeId, ...interior]);
    // include the closing Join(s): a join directly downstream of the parallel or its interior
    for (const from of [nodeId, ...interior]) {
      for (const to of ctx.controlAdj.get(from) ?? []) {
        if (ctx.typeOf.get(to) === "join") members.add(to);
      }
    }
    return [...members];
  }
  if (type === "loop") {
    const bodyStarts = (ctx.controlOut.get(nodeId) ?? [])
      .filter((c) => (c.handle ?? "") !== "done")
      .map((c) => c.to);
    const body = collectUntil(bodyStarts, ctx.controlAdj, (id) => id === nodeId);
    return [nodeId, ...body];
  }
  return [];
}

export function validateFlow(doc: FlowDocument): FlowProblem[] {
  const problems: FlowProblem[] = [];
  if (!doc.nodes.length) return problems;

  const ctx = build(doc);
  const label = (id: string) => ctx.typeOf.get(id) ?? id;

  // --- Per-edge legality (mostly for loaded/legacy documents) ---
  const cardinality = new Map<string, { count: number; max: number; target: string }>();
  for (const e of doc.edges) {
    if (!ctx.typeOf.has(e.source) || !ctx.typeOf.has(e.target)) continue;
    if (e.source === e.target) {
      problems.push({
        severity: "error",
        code: "self_loop",
        message: `${label(e.source)} connects to itself.`,
        nodeIds: [e.source],
      });
      continue;
    }
    const sPort = sourcePortType(ctx.typeOf.get(e.source), e.sourceHandle ?? null);
    const tSpec = targetPortSpec(ctx.typeOf.get(e.target), e.targetHandle ?? null);
    if (!sPort || !tSpec) {
      problems.push({
        severity: "error",
        code: "illegal_edge",
        message: `Invalid connection between ${label(e.source)} and ${label(e.target)}.`,
        nodeIds: [e.source, e.target],
      });
      continue;
    }
    if (sPort !== tSpec.portType) {
      problems.push({
        severity: "error",
        code: "illegal_edge",
        message: `A ${sPort} output is wired to a ${tSpec.portType} input (${label(e.source)} → ${label(e.target)}).`,
        nodeIds: [e.source, e.target],
      });
      continue;
    }
    if (tSpec.maxEdges != null) {
      const key = `${e.target}::${e.targetHandle ?? ""}`;
      const row = cardinality.get(key) ?? { count: 0, max: tSpec.maxEdges, target: e.target };
      row.count += 1;
      cardinality.set(key, row);
    }
  }
  for (const { count, max, target } of cardinality.values()) {
    if (count > max) {
      problems.push({
        severity: "error",
        code: "cardinality",
        message: `${label(target)} accepts ${max} connection${max > 1 ? "s" : ""} on this input, but has ${count}.`,
        nodeIds: [target],
      });
    }
  }

  // --- Cycles ---
  const cycle = findCycle(ctx);
  if (cycle.length) {
    problems.push({
      severity: "error",
      code: "cycle",
      message: `These nodes form a loop: ${cycle.map(label).join(" → ")} → …`,
      nodeIds: cycle,
    });
  }

  const nodesByType = (t: string) => ctx.ids.filter((id) => ctx.typeOf.get(id) === t);
  const parallels = nodesByType("parallel");
  const joins = nodesByType("join");
  const loops = nodesByType("loop");
  const triggers = ctx.ids.filter((id) => TRIGGER_TYPES.has(ctx.typeOf.get(id) ?? ""));

  // --- Fork / join balance ---
  for (const p of parallels) {
    const downstream = reach([p], ctx.controlAdj);
    if (![...downstream].some((id) => ctx.typeOf.get(id) === "join")) {
      problems.push({
        severity: "error",
        code: "parallel_no_join",
        message: "Parallel has no matching Join downstream to merge its branches.",
        nodeIds: [p],
      });
    }
  }
  for (const j of joins) {
    const upstream = reach([j], ctx.controlRev);
    if (![...upstream].some((id) => ctx.typeOf.get(id) === "parallel")) {
      problems.push({
        severity: "error",
        code: "join_no_parallel",
        message: "Join has no matching Parallel upstream.",
        nodeIds: [j],
      });
    }
  }

  // --- Same-kind nesting (the resource-explosion cases) ---
  for (const p of parallels) {
    const branchStarts = (ctx.controlOut.get(p) ?? []).map((c) => c.to);
    const interior = collectUntil(
      branchStarts,
      ctx.controlAdj,
      (id) => id === p || ctx.typeOf.get(id) === "join"
    );
    const nested = [...interior].find((id) => ctx.typeOf.get(id) === "parallel");
    if (nested) {
      problems.push({
        severity: "error",
        code: "nested_parallel",
        message: "A Parallel is nested inside another Parallel's branch. Flatten it or move it after the Join.",
        nodeIds: [p, nested],
      });
    }
  }
  for (const l of loops) {
    const bodyStarts = (ctx.controlOut.get(l) ?? [])
      .filter((c) => (c.handle ?? "") !== "done")
      .map((c) => c.to);
    const body = collectUntil(bodyStarts, ctx.controlAdj, (id) => id === l);
    const nested = [...body].find((id) => ctx.typeOf.get(id) === "loop");
    if (nested) {
      problems.push({
        severity: "error",
        code: "nested_loop",
        message: "A Loop is nested inside another Loop's body. Nested loops are not supported.",
        nodeIds: [l, nested],
      });
    }
  }

  // --- Resource budget (warnings) ---
  const totalBranches = parallels.reduce(
    (sum, p) => sum + clampHandleCount(ctx.configOf.get(p)?.branchCount, 2),
    0
  );
  if (totalBranches > MAX_TOTAL_BRANCHES) {
    problems.push({
      severity: "warning",
      code: "resource_branches",
      message: `This flow forks into ${totalBranches} parallel branches (soft cap ${MAX_TOTAL_BRANCHES}); it may be slow or costly.`,
      nodeIds: parallels,
    });
  }
  const totalIterations = loops.reduce((sum, l) => {
    const n = Number(ctx.configOf.get(l)?.maxIterations);
    return sum + (Number.isFinite(n) ? n : 50);
  }, 0);
  if (totalIterations > MAX_TOTAL_LOOP_ITERATIONS) {
    problems.push({
      severity: "warning",
      code: "resource_iterations",
      message: `Loops may run up to ${totalIterations} iterations total (soft cap ${MAX_TOTAL_LOOP_ITERATIONS}); consider lowering Max iterations.`,
      nodeIds: loops,
    });
  }

  // --- Warnings: entry, reachability, ordering, data completeness ---
  if (!triggers.length) {
    problems.push({
      severity: "warning",
      code: "no_trigger",
      message: "No trigger node; the flow has no message source to run against.",
      nodeIds: [],
    });
  } else {
    const reachable = reach(triggers, ctx.controlAdj);
    for (const id of ctx.ids) {
      const t = ctx.typeOf.get(id) ?? "";
      if (TRIGGER_TYPES.has(t) || DATA_ONLY_TYPES.has(t)) continue;
      if (!reachable.has(id)) {
        problems.push({
          severity: "warning",
          code: "orphan",
          message: `${label(id)} isn't connected to a trigger and won't run.`,
          nodeIds: [id],
        });
      }
    }
  }

  // Uncontrolled control fan-in (non-join merge points).
  for (const id of ctx.ids) {
    if (ctx.typeOf.get(id) === "join") continue;
    if ((ctx.controlInCount.get(id) ?? 0) > 1) {
      problems.push({
        severity: "warning",
        code: "fan_in",
        message: `${label(id)} merges multiple inputs; they run in upstream order.`,
        nodeIds: [id],
      });
    }
  }

  // Action before classify.
  const classifies = nodesByType("classify");
  if (classifies.length) {
    for (const id of ctx.ids) {
      const t = ctx.typeOf.get(id) ?? "";
      if (t !== "file" && t !== "reply") continue;
      const ancestors = reach([id], ctx.controlRev);
      if (![...ancestors].some((a) => ctx.typeOf.get(a) === "classify")) {
        problems.push({
          severity: "warning",
          code: "action_before_classify",
          message: `${label(id)} runs before any Classify, so messages won't have categories yet.`,
          nodeIds: [id],
        });
      }
    }
  }

  // AI nodes with no model wired or selected.
  for (const id of ctx.ids) {
    const t = ctx.typeOf.get(id) ?? "";
    const cfg = ctx.configOf.get(id) ?? {};
    const hasConfigModel = typeof cfg.model === "string" && cfg.model.trim().length > 0;
    if (t === "ai") {
      const hasWiredModel = ctx.dataInHandles.get(id)?.has("model") ?? false;
      if (!hasWiredModel && !hasConfigModel) {
        problems.push({
          severity: "warning",
          code: "missing_model",
          message: "AI hub has no model wired or a fallback selected.",
          nodeIds: [id],
        });
      }
    } else if (t === "chat_bot" && !hasConfigModel) {
      problems.push({
        severity: "warning",
        code: "missing_model",
        message: "Chat bot has no model selected.",
        nodeIds: [id],
      });
    }
  }

  // Forward Email nodes missing target recipient address (blocking error).
  for (const id of ctx.ids) {
    const t = ctx.typeOf.get(id) ?? "";
    if (t === "forward_email" || t === "forward") {
      const cfg = ctx.configOf.get(id) ?? {};
      const target = (cfg.targetEmail ?? cfg.to ?? cfg.target_email ?? cfg.recipient ?? "") as string;
      const trimmed = typeof target === "string" ? target.trim() : "";
      if (!trimmed) {
        problems.push({
          severity: "error",
          code: "incomplete_node",
          message: `${label(id)} is missing a target recipient email address.`,
          nodeIds: [id],
        });
      } else if (/[<>"'`;()\\/\r\n\t\s]/.test(trimmed) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        problems.push({
          severity: "error",
          code: "invalid_email",
          message: `${label(id)} has an invalid target email address: ${trimmed}`,
          nodeIds: [id],
        });
      }
    }
  }

  return problems;
}
