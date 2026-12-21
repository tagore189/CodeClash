import { Dialog, Button } from "../ui/components";

// Reference image preview shown in an accessible dialog.
export function ChallengeReferencePreview({ open, title, imageUrl, onClose }) {
  return (
    <Dialog open={open} title={title || "Challenge reference"} onClose={onClose}>
      <img
        src={imageUrl}
        alt={title || "Challenge reference image"}
        className="cc-reference-preview"
        style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain", display: "block", margin: "0 auto" }}
      />
    </Dialog>
  );
}
