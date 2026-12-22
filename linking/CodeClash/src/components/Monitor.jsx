import { useParams } from "react-router-dom";
import HostAccess from "./HostAccess";
import ReviewWorkspace from "./ReviewWorkspace";

export default function Monitor() {
  const { challengeId } = useParams();
  return <HostAccess>{id => <ReviewWorkspace key={id + ":" + challengeId} challengeId={challengeId} />}</HostAccess>;
}
