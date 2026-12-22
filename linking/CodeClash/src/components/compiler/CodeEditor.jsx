import { useEffect } from "react";
// Code editor: textarea-based, preserves clipboard and anti-cheat rules.
export function CodeEditor({
  activeTab,
  onCursor,
  value,
  onChange,
  onPaste,
  onCopy,
  onCut,
  onContextMenu,
  onDrop,
  onDragOver,
  disabled,
}) {
  useEffect(() => { onCursor({ line: 1, column: 1 }); }, [onCursor]);
  function trackCursor({ currentTarget: input }) {
    const offset = input.selectionDirection === "backward" ? input.selectionStart : input.selectionEnd;
    const lines = input.value.slice(0, offset).split("\n");
    onCursor({ line: lines.length, column: lines.at(-1).length + 1 });
  }
  return (
    <div className="cc-code-editor-wrap" role="tabpanel" id="cc-editor" aria-label={activeTab}>
      <textarea
        aria-label={`Edit ${activeTab}`}
        className="cc-code-editor"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onPaste={onPaste}
        onCopy={onCopy}
        onCut={onCut}
        onContextMenu={onContextMenu}
        onDrop={onDrop}
        onDragOver={onDragOver}
        readOnly={disabled}
        onSelect={trackCursor}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
      />
    </div>
  );
}
