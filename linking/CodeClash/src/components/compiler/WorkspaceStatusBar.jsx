import { Badge } from "../ui/components";

// Workspace status bar: level, file count, saved/draft state.
export function WorkspaceStatusBar({ level, fileCount, draftState, activeTab, cursor }) {
  return (
    <footer className="cc-workspace-statusbar" aria-label="Workspace status">
      <div className="cc-statusbar-row">
        <span className="cc-statusbar-item">
          <Badge data-level={level}>{level}</Badge>
        </span>
        <span className="cc-statusbar-item" aria-label="File count">
          {fileCount} file{fileCount === 1 ? "" : "s"}
        </span>
        <span>{activeTab}</span>
        <span>Ln {cursor.line}, Col {cursor.column}</span>
        <span className="cc-statusbar-item" role="status" aria-label="Draft state">
          {draftState}
        </span>
      </div>
    </footer>
  );
}
