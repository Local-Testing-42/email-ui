import { useMemo, useState } from "react";
import { NODE_CATEGORIES, NODE_KINDS } from "./palette";
import type { NodeCategory } from "./palette";

export function NodePalette() {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NODE_CATEGORIES.map((cat) => [cat, cat !== "Triggers" && cat !== "Actions"]))
  );

  const onDragStart = (e: React.DragEvent, type: string) => {
    e.dataTransfer.setData("application/reactflow", type);
    e.dataTransfer.effectAllowed = "move";
  };

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<NodeCategory, typeof NODE_KINDS>();
    for (const cat of NODE_CATEGORIES) map.set(cat, []);
    for (const kind of NODE_KINDS) {
      if (
        q &&
        !kind.label.toLowerCase().includes(q) &&
        !kind.type.toLowerCase().includes(q) &&
        !kind.description.toLowerCase().includes(q)
      ) {
        continue;
      }
      map.get(kind.category)?.push(kind);
    }
    return map;
  }, [query]);

  return (
    <div className="card palette">
      <div className="section-title">Nodes</div>
      <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>
        Drag onto the canvas
      </p>
      <input
        className="palette-search"
        type="search"
        placeholder="Search nodes..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {NODE_CATEGORIES.map((cat) => {
        const items = grouped.get(cat) ?? [];
        if (items.length === 0) return null;
        const isCollapsed = collapsed[cat] && !query;
        return (
          <div key={cat} className="palette-group">
            <button
              type="button"
              className="palette-group-toggle"
              onClick={() => setCollapsed((c) => ({ ...c, [cat]: !c[cat] }))}
            >
              <span>{cat}</span>
              <span className="muted">{isCollapsed ? "+" : "−"}</span>
            </button>
            {!isCollapsed &&
              items.map((kind) => (
                <div
                  key={kind.type}
                  className="node-chip"
                  draggable
                  onDragStart={(e) => onDragStart(e, kind.type)}
                  title={kind.description}
                  data-node-type={kind.type}
                  data-testid={`node-palette-${kind.type}`}
                >
                  <span className="node-dot" style={{ background: kind.color }} />
                  <span>{kind.label}</span>
                </div>
              ))}
          </div>
        );
      })}
    </div>
  );
}
