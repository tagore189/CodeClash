import { useEffect, useState } from "react";
import { Badge } from "../ui/components";

// Client-side countdown display. Deadlines remain server-enforced; this is
// purely presentational and never authorizes participation.
export function ChallengeDeadline({ endTime }) {
  const [remaining, setRemaining] = useState(null);

  useEffect(() => {
    if (!endTime) { setRemaining(null); return undefined; }
    const tick = () => {
      const total = new Date(endTime).getTime() - Date.now();
      if (total <= 0) { setRemaining("0d 0h 0m 0s"); return; }
      const seconds = Math.floor((total / 1000) % 60);
      const minutes = Math.floor((total / 1000 / 60) % 60);
      const hours = Math.floor((total / (1000 * 60 * 60)) % 24);
      const days = Math.floor(total / (1000 * 60 * 60 * 24));
      setRemaining(`${days}d ${hours}h ${minutes}m ${seconds}s`);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [endTime]);

  if (!endTime) return <Badge className="cc-deadline-none">No deadline</Badge>;
  return <Badge className="cc-deadline" data-ended={remaining === "0d 0h 0m 0s"}>Deadline: {remaining}</Badge>;
}
