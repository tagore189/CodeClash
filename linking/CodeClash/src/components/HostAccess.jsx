import { Navigate } from "react-router-dom";
import { useAuthDisplay } from "../context/authDisplay";
import { Alert, Button } from "./ui/components";
import "../styles/Host.css";

// Presentation gate only. Each request still requires server authorization.
export default function HostAccess({ children }) {
  const { status, user, refreshAuth } = useAuthDisplay();
  if (status === "loading") return <p role="status">Verifying host access...</p>;
  if (status === "anonymous") return <Navigate replace to="/login" />;
  if (status === "unavailable") return <Alert tone="error">Unable to verify access. <Button onClick={refreshAuth}>Retry</Button></Alert>;
  if (user?.role !== "host") return <Alert tone="error">Host access is required.</Alert>;
  return children(user.id);
}
