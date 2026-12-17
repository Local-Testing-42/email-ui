import { useEffect, useRef } from "react";

type Props = {
  value: string;
  onChange: (html: string) => void;
  minHeight?: number;
};

const FONT_SIZES: { label: string; value: string }[] = [
  { label: "Small", value: "1" },
  { label: "Normal", value: "3" },
  { label: "Large", value: "5" },
  { label: "Huge", value: "7" },
];

type Tool = { label: string; title: string; command: string; style?: React.CSSProperties };

const TOOLS: Tool[] = [
  { label: "B", title: "Bold", command: "bold", style: { fontWeight: 700 } },
  { label: "I", title: "Italic", command: "italic", style: { fontStyle: "italic" } },
  { label: "U", title: "Underline", command: "underline", style: { textDecoration: "underline" } },
  { label: "• List", title: "Bulleted list", command: "insertUnorderedList" },
  { label: "1. List", title: "Numbered list", command: "insertOrderedList" },
  { label: "⇥", title: "Indent", command: "indent" },
  { label: "⇤", title: "Outdent", command: "outdent" },
  { label: "Tx", title: "Clear formatting", command: "removeFormat" },
];

export function RichTextEditor({ value, onChange, minHeight = 160 }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el && value !== el.innerHTML && document.activeElement !== el) {
      el.innerHTML = value;
    }
  }, [value]);

  const exec = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    if (ref.current) onChange(ref.current.innerHTML);
  };

  return (
    <div className="rte">
      <div className="rte-toolbar">
        <select
          className="rte-size"
          defaultValue="3"
          title="Font size"
          onMouseDown={(e) => e.stopPropagation()}
          onChange={(e) => exec("fontSize", e.target.value)}
        >
          {FONT_SIZES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        {TOOLS.map((t) => (
          <button
            key={t.command}
            type="button"
            className="rte-btn"
            title={t.title}
            style={t.style}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec(t.command)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        ref={ref}
        className="rte-content"
        style={{ minHeight }}
        contentEditable
        suppressContentEditableWarning
        onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
      />
    </div>
  );
}
