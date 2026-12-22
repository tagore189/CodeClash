import { FilePlus2, FolderOpen, Trash2, FileCode2 } from "lucide-react";
import { Button, IconButton } from "../ui/components";
import { isCoreFile } from "../../lib/compiler";

export function FileExplorer({ files, activeTab, onSelectFile, onAddFile, onRemoveFile, isOpen, onToggle, disabled }) {
  return (
    <section className="cc-file-explorer" aria-label="Files" data-open={isOpen}>
      <header className="cc-file-explorer-header">
        <Button variant="ghost" size="sm" onClick={onToggle} aria-expanded={isOpen} aria-label="Toggle files">
          <FolderOpen size={18} aria-hidden="true" /><span>Files</span>
        </Button>
        <IconButton size="sm" onClick={onAddFile} disabled={disabled} label="Add file">
          <FilePlus2 size={16} aria-hidden="true" />
        </IconButton>
      </header>
      {isOpen && <div className="cc-file-list">
        {Object.keys(files).map((file) => (
          <div className="cc-file-row" key={file}>
            <button className="cc-file-item" aria-pressed={activeTab === file} onClick={() => onSelectFile(file)}>
              <FileCode2 size={16} aria-hidden="true" />{file}
            </button>
            {!isCoreFile(file, files) &&
              <button className="cc-file-remove" disabled={disabled} aria-label={`Delete ${file}`}
                onClick={() => onRemoveFile(file)}><Trash2 size={15} aria-hidden="true" /></button>}
          </div>
        ))}
      </div>}
    </section>
  );
}
