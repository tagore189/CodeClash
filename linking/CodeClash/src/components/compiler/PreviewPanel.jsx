import { useRef, useState } from "react";
import { Maximize2, Minimize2, Monitor } from "lucide-react";
import ExecutablePreview from "../ExecutablePreview";
import { IconButton } from "../ui/components";

export function PreviewPanel({ document }) {
  const dialog = useRef(null);
  const [full, setFull] = useState(false);
  const preview = <ExecutablePreview title="Live preview" document={document} />;
  return (
    <section className="cc-preview-panel" aria-label="Live preview">
      <header className="cc-panel-header">
        <h2><Monitor size={16} aria-hidden="true" />Live preview</h2>
        <IconButton size="sm" label="Fullscreen preview" onClick={() => {
          setFull(true);
          dialog.current.showModal();
        }}><Maximize2 size={16} aria-hidden="true" /></IconButton>
      </header>
      {!full && preview}
      <dialog ref={dialog} className="cc-full-preview" aria-label="Fullscreen preview" onClose={() => setFull(false)}>
        <header className="cc-panel-header">
          <h2>Live preview</h2>
          <IconButton size="sm" label="Exit fullscreen" onClick={() => dialog.current.close()}>
            <Minimize2 size={16} aria-hidden="true" />
          </IconButton>
        </header>
        {full && preview}
      </dialog>
    </section>
  );
}
