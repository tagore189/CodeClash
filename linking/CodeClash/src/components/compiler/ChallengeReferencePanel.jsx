import { useState } from "react";
import { Image } from "lucide-react";
import { Button } from "../ui/components";
import { ChallengeReferencePreview } from "../challenges/ChallengeReferencePreview";

export function ChallengeReferencePanel({ imageUrl, title }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label="View reference image">
      <Image size={16} aria-hidden="true" /> Reference
    </Button>
    <ChallengeReferencePreview open={open} title={title} imageUrl={imageUrl} onClose={() => setOpen(false)} />
  </>;
}
