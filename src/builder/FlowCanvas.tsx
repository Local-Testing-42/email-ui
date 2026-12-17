import { useCallback, useRef } from "react";
import ReactFlow, {
  Background,
  Controls,
  ReactFlowProvider,
  addEdge,
  useReactFlow,
} from "reactflow";
import type {
  Connection,
  Edge,
  Node,
  OnConnectStartParams,
  OnEdgesChange,
  OnNodesChange,
} from "reactflow";
import { nodeTypes } from "./nodes";
import { NODE_KIND_BY_TYPE, clampHandleCount, defaultConfigFor } from "./palette";
import { canConnect, nodeHasPortOfType, sourcePortType, targetPortSpec } from "./connectionRules";

interface Props {
  nodes: Node[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  setNodes: React.Dispatch<React.SetStateAction<Node[]>>;
  setEdges: React.Dispatch<React.SetStateAction<Edge[]>>;
  onSelectNode: (id: string | null) => void;
}

let idCounter = 1;
function nextNodeId(type: string): string {
  return `${type}-${Date.now()}-${idCounter++}`;
}

function Canvas(props: Props) {
  const { nodes, edges, onNodesChange, onEdgesChange, setNodes, setEdges, onSelectNode } = props;
  const wrapper = useRef<HTMLDivElement>(null);
  const rf = useReactFlow();

  const isValidConnection = useCallback(
    (c: Connection) => canConnect(c, rf.getNodes(), rf.getEdges()),
    [rf]
  );

  // Dim nodes that can't accept the connection being dragged; leave compatible
  // ones at full strength so valid drop targets stand out.
  const onConnectStart = useCallback(
    (_: unknown, { nodeId, handleId, handleType }: OnConnectStartParams) => {
      if (!nodeId || !handleType) return;
      const src = rf.getNode(nodeId);
      if (!src) return;
      const neededType =
        handleType === "source"
          ? sourcePortType(src.type, handleId)
          : targetPortSpec(src.type, handleId)?.portType ?? null;
      if (!neededType) return;
      const candidateSide = handleType === "source" ? "target" : "source";
      setNodes((nds) =>
        nds.map((n) => {
          if (n.id === nodeId) return n;
          const ok = nodeHasPortOfType(n.type, neededType, candidateSide);
          return { ...n, style: { ...n.style, opacity: ok ? 1 : 0.35 } };
        })
      );
    },
    [rf, setNodes]
  );

  const clearConnectHints = useCallback(() => {
    setNodes((nds) =>
      nds.map((n) => {
        if (!n.style || n.style.opacity === undefined) return n;
        const { opacity: _drop, ...rest } = n.style;
        return { ...n, style: rest };
      })
    );
  }, [setNodes]);

  const onConnect = useCallback(
    (c: Connection) => {
      if (!canConnect(c, rf.getNodes(), rf.getEdges())) return;
      setEdges((eds) => addEdge({ ...c, id: `e-${Date.now()}` }, eds));
    },
    [rf, setEdges]
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const type = e.dataTransfer.getData("application/reactflow");
      if (!type || !NODE_KIND_BY_TYPE[type]) return;
      const position = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const kind = NODE_KIND_BY_TYPE[type];
      const node: Node = {
        id: nextNodeId(type),
        type,
        position,
        data: { label: kind.label, config: defaultConfigFor(type) },
      };

      // Dropping a Parallel scaffolds its matching Join (pre-wired) so the
      // fork/join scope is balanced and obvious from the start.
      if (type === "parallel") {
        const branchCount = clampHandleCount(node.data.config?.branchCount, 2);
        const join: Node = {
          id: nextNodeId("join"),
          type: "join",
          position: { x: position.x + 360, y: position.y },
          data: {
            label: NODE_KIND_BY_TYPE.join.label,
            config: { ...defaultConfigFor("join"), inputCount: branchCount },
          },
        };
        const pairEdges: Edge[] = Array.from({ length: branchCount }, (_, i) => ({
          id: `e-${Date.now()}-${i}`,
          source: node.id,
          sourceHandle: `branch-${i}`,
          target: join.id,
          targetHandle: `in-${i}`,
        }));
        setNodes((nds) => nds.concat(node, join));
        setEdges((eds) => eds.concat(pairEdges));
        return;
      }

      setNodes((nds) => nds.concat(node));
    },
    [rf, setNodes, setEdges]
  );

  return (
    <div className="canvas-wrap" ref={wrapper} style={{ width: "100%", height: "100%" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectStart={onConnectStart}
        onConnectEnd={clearConnectHints}
        isValidConnection={isValidConnection}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onNodeClick={(_, node) => onSelectNode(node.id)}
        onPaneClick={() => onSelectNode(null)}
        fitView
        fitViewOptions={{ padding: 0.35, maxZoom: 0.75 }}
        defaultViewport={{ x: 0, y: 0, zoom: 0.75 }}
        connectionRadius={36}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#2a2a2a" gap={18} />
        <Controls />
      </ReactFlow>
    </div>
  );
}

export function FlowCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
