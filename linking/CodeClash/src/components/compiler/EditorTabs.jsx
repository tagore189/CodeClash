import { useEffect, useRef } from "react";

export function EditorTabs({ files, activeTab, onSelectFile }) {
  const list = useRef(null);
  useEffect(() => {
    list.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeTab]);
  const names = Object.keys(files);
  function move(event, index) {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: names.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = (next + names.length) % names.length;
    onSelectFile(names[target]);
    list.current.children[target].focus();
  }
  return (
    <div className="cc-tabs-wrap" role="tablist" aria-label="Open files" ref={list}>
      {names.map((file, index) => (
        <button key={file} role="tab" aria-selected={activeTab === file} aria-controls="cc-editor"
          tabIndex={activeTab === file ? 0 : -1} className="cc-tab"
          onKeyDown={(event) => move(event, index)} onClick={() => onSelectFile(file)}>
          {file}
        </button>
      ))}
    </div>
  );
}
