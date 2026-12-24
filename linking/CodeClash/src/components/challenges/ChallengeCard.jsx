import { Bookmark } from "lucide-react";
import { useCallback, useState, useEffect } from "react";
import { Button, Badge, Alert, Dialog } from "../ui/components";
import { ChallengeStatus } from "./ChallengeStatus";
import { ChallengeDeadline } from "./ChallengeDeadline";
import { DifficultyBadge } from "./DifficultyBadge";

// A single challenge card: title, description, difficulty, status, deadline,
// reference preview, per-challenge level choice and join action.
export function ChallengeCard({
  challenge,
  saved, onBookmark, onReveal,
  isLoggedIn,
  onJoin,
  selectedLevel,
  onLevelChange,
}) {
  const { _id, title, description, image, end, difficulty } = challenge;
  const stored = localStorage.getItem(`level_${_id}`);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [choice, setChoice] = useState(stored || "Beginner");
  const level = selectedLevel ?? choice;

  const handleLevelClick = useCallback(
    (next) => {
      localStorage.setItem(`level_${_id}`, next);
      setChoice(next);
      onLevelChange?.(next);
    },
    [_id, onLevelChange]
  );

  const ended = end ? new Date(end).getTime() <= Date.now() : false;
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const disabled = ended || challenge.locked;

  const handleJoin = () => {
    if (disabled) return;
    onJoin?.(_id, level, end);
  };

  return (
    <article className="cc-challenge-card">
      <header className="cc-challenge-card-header">
        <h3 className="cc-challenge-card-title">{title}</h3>
        <div className="cc-challenge-card-meta">
          {onBookmark && <Button variant="secondary" size="sm" disabled={saving} aria-pressed={saved} aria-label={saved?"Remove bookmark":"Save challenge"} onClick={async()=>{setSaving(true);setError("");try{await onBookmark(_id);}catch(e){setError(e.message);}finally{setSaving(false);}}}><Bookmark size={16} fill={saved?"currentColor":"none"}/></Button>}
          <DifficultyBadge difficulty={difficulty} />
          <ChallengeStatus endTime={end} />
        </div>
      </header>
      <div className="cc-challenge-card-body">
        {error&&<p role="alert">{error}</p>}
        {challenge.locked && <Reveal at={challenge.revealAt} refresh={onReveal}/>}
        <p className="cc-challenge-card-description">{challenge.locked?"Mystery challenge · Instructions unlock at the start.":description || "No description available."}</p>
        <ChallengeDeadline endTime={end} />
        {image && (
          <div className="cc-challenge-card-image">
            <Button variant="secondary" size="sm" onClick={() => setPreviewOpen(true)}>
              Preview reference
            </Button>
          </div>
        )}
      </div>
      <footer className="cc-challenge-card-footer">
        <div className="cc-level-picker">
          <span className="cc-level-label">Your entry level</span>
          {["Beginner", "Intermediate", "Advanced"].map((option) => {
            const active = level === option;
            return (
              <Button
                key={option}
                variant={active ? "primary" : "secondary"}
                size="sm"
                onClick={() => handleLevelClick(option)}
                aria-pressed={active}
              >
                {option}
              </Button>
            );
          })}
        </div>
        <Button
          className="cc-join-button"
          variant="primary"
          disabled={disabled}
          onClick={handleJoin}
        >
          {challenge.locked ? "Awaiting reveal" : ended ? "Competition ended" : !isLoggedIn ? "Log in to join" : "Join challenge"}
        </Button>
      </footer>
      {previewOpen && (
        <Dialog
          open={previewOpen}
          title={title}
          onClose={() => setPreviewOpen(false)}
        >
          <Alert tone="info">Reference image for <strong>{title}</strong>.</Alert>
          {image && <img src={image} alt={`${title} reference`} className="cc-reference-preview" style={{ maxWidth: "100%", maxHeight: "60vh", objectFit: "contain", display: "block", margin: "var(--space-4) auto" }} />}
        </Dialog>
      )}
    </article>
  );
}

function Reveal({at,refresh}){
  const [now,tick]=useState(Date.now);
  useEffect(()=>{
    const timer=setInterval(()=>{
      tick(Date.now());
      if(Date.now()>=Date.parse(at)){clearInterval(timer);refresh?.();}
    },1000);
    return ()=>clearInterval(timer);
  },[at,refresh]);
  const seconds=Math.max(0,Math.ceil((Date.parse(at)-now)/1000));
  return <strong>Reveals {new Date(at).toLocaleString()} · {Math.floor(seconds/3600)}h {Math.floor(seconds/60)%60}m {seconds%60}s</strong>;
}
