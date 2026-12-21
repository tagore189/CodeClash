import { useCallback, useState } from "react";
import { Button, Badge, Alert, Dialog } from "../ui/components";
import { ChallengeStatus } from "./ChallengeStatus";
import { ChallengeDeadline } from "./ChallengeDeadline";
import { DifficultyBadge } from "./DifficultyBadge";

// A single challenge card: title, description, difficulty, status, deadline,
// reference preview, per-challenge level choice and join action.
export function ChallengeCard({
  challenge,
  isLoggedIn,
  onJoin,
  selectedLevel,
  onLevelChange,
}) {
  const { _id, title, description, image, end, difficulty } = challenge;
  const stored = localStorage.getItem(`level_${_id}`);
  const [previewOpen, setPreviewOpen] = useState(false);
  const level = selectedLevel ?? (stored || "Beginner");

  const handleLevelClick = useCallback(
    (next) => {
      localStorage.setItem(`level_${_id}`, next);
      onLevelChange?.(next);
    },
    [_id, onLevelChange]
  );

  const ended = end ? new Date(end).getTime() <= Date.now() : false;
  const disabled = ended || !isLoggedIn;

  const handleJoin = () => {
    if (disabled) return;
    onJoin?.(_id, level, end);
  };

  return (
    <article className="cc-challenge-card">
      <header className="cc-challenge-card-header">
        <h3 className="cc-challenge-card-title">{title}</h3>
        <div className="cc-challenge-card-meta">
          <DifficultyBadge difficulty={difficulty} />
          <ChallengeStatus endTime={end} />
        </div>
      </header>
      <div className="cc-challenge-card-body">
        <p className="cc-challenge-card-description">{description || "No description available."}</p>
        {difficulty && (
          <p className="cc-challenge-card-detail">
            <span className="cc-label">Difficulty</span> <DifficultyBadge difficulty={difficulty} />
          </p>
        )}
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
          <span className="cc-level-label">Level</span>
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
          {ended ? "Competition ended" : !isLoggedIn ? "Log in to join" : "Join challenge"}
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
