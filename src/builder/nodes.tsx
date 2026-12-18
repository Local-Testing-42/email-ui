import { Fragment, useMemo } from "react";
import { Handle, Position, useNodeId, useStore } from "reactflow";
import type { NodeProps } from "reactflow";
import type { TokenUsage } from "../types";
import { NODE_KIND_BY_TYPE, clampHandleCount } from "./palette";

const AI_PORTS = [
  { id: "model", label: "model" },
  { id: "tools", label: "tools" },
] as const;

function formatTokenCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}

function TokenUsageLine({ usage }: { usage: TokenUsage }) {
  const prompt = usage.prompt_tokens ?? 0;
  const completion = usage.completion_tokens ?? 0;
  const total = usage.total_tokens ?? prompt + completion;
  const title = [
    `prompt ${prompt.toLocaleString()}`,
    `completion ${completion.toLocaleString()}`,
    `total ${total.toLocaleString()}`,
    usage.cost != null ? `cost ${usage.cost}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="rf-usage" title={title}>
      <span className="rf-usage-badge">{formatTokenCount(total)} tokens</span>
      <span className="rf-usage-detail">
        {formatTokenCount(prompt)} in / {formatTokenCount(completion)} out
      </span>
    </div>
  );
}

function useConnectedTargetHandles(): Set<string> {
  const nodeId = useNodeId();
  const key = useStore((s) => {
    if (!nodeId) return "";
    return s.edges
      .filter((e) => e.target === nodeId && e.targetHandle)
      .map((e) => e.targetHandle as string)
      .sort()
      .join("|");
  });
  return useMemo(() => new Set(key ? key.split("|") : []), [key]);
}

function PlatformNode({ type, data, selected }: NodeProps) {
  const kind = NODE_KIND_BY_TYPE[type];
  const color = kind?.color ?? "#a0a0a0";
  const rawLabel = (data?.label as string) || kind?.label || type;
  const label = String(rawLabel).replace(/\s*\(legacy\)/gi, "").trim() || kind?.label || type;
  const runStatus = data?.runStatus as string | undefined;
  const statusClass = runStatus ? ` run-${runStatus}` : "";
  const config = (data?.config as Record<string, unknown>) || {};
  const hasIo = Boolean(data?.hasIo);
  const tokenUsage = data?.tokenUsage as TokenUsage | undefined;
  const connectedTargets = useConnectedTargetHandles();

  if (type === "parallel") {
    const count = clampHandleCount(config.branchCount, 2);
    return (
      <div className={`${selected ? "rf-node selected rf-node-fork" : "rf-node rf-node-fork"}${statusClass}`}>
        <Handle type="target" position={Position.Left} id="in" />
        <div className="rf-title">
          <span className="node-dot" style={{ background: color }} />
          {label}
          {runStatus === "running" && <span className="run-indicator" aria-label="Running" />}
          {hasIo && <span className="io-badge" title="Has run output" />}
        </div>
        <div className="rf-type">{type}</div>
        {Array.from({ length: count }, (_, i) => (
          <Handle
            key={`branch-${i}`}
            type="source"
            position={Position.Right}
            id={`branch-${i}`}
            style={{ top: `${((i + 1) / (count + 1)) * 100}%` }}
          />
        ))}
      </div>
    );
  }

  if (type === "join") {
    const count = clampHandleCount(config.inputCount, 2);
    return (
      <div className={`${selected ? "rf-node selected rf-node-join" : "rf-node rf-node-join"}${statusClass}`}>
        {Array.from({ length: count }, (_, i) => (
          <Handle
            key={`in-${i}`}
            type="target"
            position={Position.Left}
            id={`in-${i}`}
            style={{ top: `${((i + 1) / (count + 1)) * 100}%` }}
          />
        ))}
        <div className="rf-title">
          <span className="node-dot" style={{ background: color }} />
          {label}
          {runStatus === "running" && <span className="run-indicator" aria-label="Running" />}
          {hasIo && <span className="io-badge" title="Has run output" />}
        </div>
        <div className="rf-type">{type}</div>
        <Handle type="source" position={Position.Right} id="out" />
      </div>
    );
  }

  if (type === "loop") {
    const outs = [
      { id: "body", label: "body", top: "38%" },
      { id: "done", label: "done", top: "72%" },
    ] as const;
    return (
      <div className={`${selected ? "rf-node selected rf-node-loop" : "rf-node rf-node-loop"}${statusClass}`}>
        <Handle type="target" position={Position.Left} id="in" />
        <div className="rf-title">
          <span className="node-dot" style={{ background: color }} />
          {label}
          {runStatus === "running" && <span className="run-indicator" aria-label="Running" />}
          {hasIo && <span className="io-badge" title="Has run output" />}
        </div>
        <div className="rf-type">loop</div>
        {outs.map((port) => (
          <Fragment key={port.id}>
            <Handle
              type="source"
              position={Position.Right}
              id={port.id}
              style={{ top: port.top }}
              title={port.label}
            />
            <span className="rf-out-blimp" style={{ top: port.top }} title={port.label}>
              {port.label}
            </span>
          </Fragment>
        ))}
      </div>
    );
  }

  if (type === "ai") {
    return (
      <div className={`${selected ? "rf-node selected rf-node-ai" : "rf-node rf-node-ai"}${statusClass}`}>
        <Handle type="target" position={Position.Left} id="in" />
        <div className="rf-title">
          <span className="node-dot" style={{ background: color }} />
          {label}
          {runStatus === "running" && <span className="run-indicator" aria-label="Running" />}
          {hasIo && <span className="io-badge" title="Has run output" />}
        </div>
        <div className="rf-type">ai hub</div>
        {tokenUsage && <TokenUsageLine usage={tokenUsage} />}
        <Handle type="source" position={Position.Right} id="out" />
        {AI_PORTS.map((port, i) => {
          const left = `${((i + 1) / (AI_PORTS.length + 1)) * 100}%`;
          const empty = !connectedTargets.has(port.id);
          return (
            <Fragment key={port.id}>
              <Handle
                type="target"
                position={Position.Bottom}
                id={port.id}
                style={{ left }}
                title={port.label}
              />
              {empty && (
                <span className="rf-handle-blimp" style={{ left }} title={port.label}>
                  {port.label}
                </span>
              )}
            </Fragment>
          );
        })}
      </div>
    );
  }

  if (type?.startsWith("tool_")) {
    return (
      <div className={`${selected ? "rf-node selected" : "rf-node"}${statusClass}`}>
        <Handle type="source" position={Position.Top} id="tools" />
        <div className="rf-title">
          <span className="node-dot" style={{ background: color }} />
          {label}
          {runStatus === "running" && <span className="run-indicator" aria-label="Running" />}
          {hasIo && <span className="io-badge" title="Has run output" />}
        </div>
        <div className="rf-type">{type}</div>
      </div>
    );
  }

  if (type === "llm_model") {
    return (
      <div className={`${selected ? "rf-node selected" : "rf-node"}${statusClass}`}>
        <Handle type="source" position={Position.Top} id="model" />
        <div className="rf-title">
          <span className="node-dot" style={{ background: color }} />
          {label}
          {runStatus === "running" && <span className="run-indicator" aria-label="Running" />}
          {hasIo && <span className="io-badge" title="Has run output" />}
        </div>
        <div className="rf-type">{type}</div>
      </div>
    );
  }

  return (
    <div className={`${selected ? "rf-node selected" : "rf-node"}${statusClass}`}>
      <Handle type="target" position={Position.Left} />
      <div className="rf-title">
        <span className="node-dot" style={{ background: color }} />
        {label}
        {runStatus === "running" && <span className="run-indicator" aria-label="Running" />}
        {hasIo && <span className="io-badge" title="Has run output" />}
      </div>
      <div className="rf-type">{type}</div>
      {type === "chat_bot" && tokenUsage && <TokenUsageLine usage={tokenUsage} />}
      <Handle type="source" position={Position.Right} id={type === "embed_rag" ? "rag" : undefined} />
    </div>
  );
}

export const nodeTypes = {
  schedule: PlatformNode,
  trigger: PlatformNode,
  filter: PlatformNode,
  parallel: PlatformNode,
  join: PlatformNode,
  loop: PlatformNode,
  classify: PlatformNode,
  summarize: PlatformNode,
  file: PlatformNode,
  reply: PlatformNode,
  forward_email: PlatformNode,
  forward: PlatformNode,
  embed_rag: PlatformNode,
  chat_bot: PlatformNode,
  ai: PlatformNode,
  llm_model: PlatformNode,
  tool_mailbox_search: PlatformNode,
  tool_get_message: PlatformNode,
  tool_list_folders: PlatformNode,
};
