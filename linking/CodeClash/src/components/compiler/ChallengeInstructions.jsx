// Challenge instructions (description) in an expandable panel.
export function ChallengeInstructions({ description, isOpen, onToggle }) {
  return (
    <section className="cc-instructions" aria-label="Challenge instructions">
      <button
        className="cc-instructions-toggle"
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        Instructions <span aria-hidden="true">{isOpen ? "-" : "+"}</span>
      </button>
      {isOpen && (
        <div className="cc-instructions-body">
          {description ? (
            <p className="cc-instructions-text">{description}</p>
          ) : (
            <p className="cc-empty">No instructions provided for this challenge.</p>
          )}
        </div>
      )}
    </section>
  );
}
