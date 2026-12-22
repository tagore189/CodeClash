import { useEffect, useRef } from "react";
import { Button, Alert } from "../ui/components";

export function SubmissionDialog({ open, onClose, onConfirm, pending, error, isLoggedIn, challengeEnded, fileNames = [] }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open) dialog.showModal();
    else dialog.close();
  }, [open]);

  return (
    <dialog className="ds-dialog" ref={ref} aria-labelledby="cc-submit-title"
      onCancel={(event) => pending ? event.preventDefault() : onClose()}>
      <div className="ds-stack">
        <h2 id="cc-submit-title">Submit code</h2>
        <p>Submit your current solution? You cannot edit it here after submission.</p>
        <p style={{ overflowWrap: "anywhere" }}>
          Included files ({fileNames.length}) — {fileNames.join(", ")}
        </p>
        {!isLoggedIn && <Alert tone="warning">Please log in again to submit.</Alert>}
        {challengeEnded && <Alert tone="error">This competition has ended.</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        <div className="cc-dialog-actions">
          <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button onClick={onConfirm} loading={pending} disabled={!isLoggedIn || challengeEnded}>
            {pending ? "Submitting..." : "Submit code"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
