import { difficultyLabel } from "../../lib/difficulty";
import { Badge } from "../ui/components";

// Difficulty chip rendered from API-provided challenge data only.
export function DifficultyBadge({ difficulty }) {
  const label = difficultyLabel(difficulty) || "Beginner";
  return <Badge className="cc-difficulty-badge" data-difficulty={String(label)}>{label}</Badge>;
}
