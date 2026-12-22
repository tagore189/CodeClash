import { useLocation, useParams } from "react-router-dom";
import HostAccess from "./HostAccess";
import ReviewWorkspace from "./ReviewWorkspace";

export default function LeaderboardHost() {
  const { state } = useLocation();
  const { level } = useParams();
  return <HostAccess>{id => <ReviewWorkspace key={[id, state?.challengeId, level].join(":")}
    ranked challengeId={state?.challengeId} level={level || state?.level} search={state?.search} />}</HostAccess>;
}
