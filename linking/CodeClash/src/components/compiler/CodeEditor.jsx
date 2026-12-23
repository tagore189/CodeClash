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
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
      />
    </div>
  );
}
