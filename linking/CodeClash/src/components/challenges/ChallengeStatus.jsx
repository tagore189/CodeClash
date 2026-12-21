import { Badge } from "../ui/components";

// Participation status derived from the challenge deadline (display only;
// the server remains authoritative for participation enforcement).
export function ChallengeStatus({ endTime }) {
  const ended = endTime ? new Date(endTime).getTime() <= Date.now() : false;
  return (
    <Badge className={`cc-challenge-status ${ended ? "cc-status-ended" : "cc-status-active"}`}>
      {ended ? "Ended" : "Active"}
    </Badge>
  );
}
