import { useRef } from "react";

// Code editor: textarea-based, preserves clipboard and anti-cheat rules.
export function CodeEditor({
  activeTab,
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
  const leaveEditor = useRef(false);
  function handleKeyDown(event) {
    const escapeTab = leaveEditor.current;
    leaveEditor.current = event.key === "Escape";
    if (escapeTab && event.key === "Tab") return;
    if (disabled || event.nativeEvent.isComposing || event.altKey) return;
    const input = event.currentTarget;
    if (event.key === "Tab" && !event.shiftKey && !event.ctrlKey && !event.metaKey && input.selectionStart === input.selectionEnd) {
      event.preventDefault();
      document.execCommand("insertText", false, "  ");
    }
  }
  return (
    <div className="cc-code-editor-wrap" role="tabpanel" id="cc-editor" aria-label={activeTab}>
      <textarea
        id="compiler-source"
        aria-description="Tab inserts two spaces. Press Escape then Tab to leave the editor."
        aria-label={`Edit ${activeTab}`}
        className="cc-code-editor"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onPaste={onPaste}
        onKeyDown={handleKeyDown}
        onCopy={onCopy}
        onCut={onCut}
        onContextMenu={onContextMenu}
        onDrop={onDrop}
        onDragOver={onDragOver}
        readOnly={disabled}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
      />
    </div>
  );
}
