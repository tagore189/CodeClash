import { useState, useEffect } from "react";
import { Clock3, Send } from "lucide-react";
import { Badge, Button } from "../ui/components";
import { formatTimeRemaining } from "../../lib/compiler";
import { ConnectionStatus } from "./ConnectionStatus";

function Countdown({ endTime, isEnded }) {
  const [remaining, setRemaining] = useState(() => formatTimeRemaining(endTime));
  useEffect(() => {
    if (!endTime || isEnded) return;
    const timer = setInterval(() => setRemaining(formatTimeRemaining(endTime)), 1000);
    return () => clearInterval(timer);
  }, [endTime, isEnded]);
  return <span className="cc-deadline-badge" title={endTime && new Date(endTime).toLocaleString()}>
    <Clock3 size={15} aria-hidden="true" />
    {isEnded ? "Competition ended" : remaining}
  </span>;
}

export function WorkspaceToolbar({ draftState, title, difficulty, endTime, isConnected, isEnded, onSubmit, pending, submitted }) {
  return (
    <header className="cc-workspace-toolbar" aria-label="Workspace toolbar">
      <div className="cc-toolbar-left">
        <h1 className="cc-challenge-title">{title}</h1>
        <Badge>{difficulty}</Badge>
        <Countdown endTime={endTime} isEnded={isEnded} />
        <span role="status" aria-label="Draft state" className="cc-draft-state">{draftState}</span>
      </div>
      <div className="cc-toolbar-right">
        <ConnectionStatus isConnected={isConnected} />
        <Button size="sm" onClick={onSubmit} disabled={pending || submitted || isEnded}>
          <Send size={15} aria-hidden="true" />
          {submitted ? "Submitted" : pending ? "Submitting..." : "Submit code"}
        </Button>
      </div>
    </header>
  );
}
