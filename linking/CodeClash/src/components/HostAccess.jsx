import { useState } from "react";
import { adminRequest } from "../api/admin";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuthDisplay } from "../context/authDisplay";
import { Alert, Button } from "./ui/components";
import "../styles/Host.css";

// Presentation gate only. Each request still requires server authorization.
export default function HostAccess({ children }) {
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const { status, user, refreshAuth, logout } = useAuthDisplay();
  if (status === "loading") return <p role="status">Verifying host access...</p>;
  if (status === "anonymous") return <Navigate replace to="/login?host=1" />;
  if (status === "unavailable") return <Alert tone="error">Unable to verify access. <Button onClick={refreshAuth}>Retry</Button></Alert>;
  if (user?.role !== "host") return (
    <main className="ops ds-stack">
      <h1>Host a contest</h1>
      <Alert tone="error">Host access is required.</Alert>
      <p>{user?.hostRequestPending ? "Your host request is awaiting review." : "Request hosting access for this participant account or sign in with an approved host account."}</p>
      {message && <p role="status">{message}</p>}
      {!user?.hostRequestPending && <Button loading={sending} onClick={async () => {
        setSending(true);
        try { await adminRequest("request-host", true); await refreshAuth(); }
        catch (error) { setMessage(error.message); }
        finally { setSending(false); }
      }}>Request host access</Button>}
      <div className="ops-row">
        <Button onClick={async () => {
          if (!await logout()) return;
          navigate("/login?host=1", { replace: true });
        }}>Switch account</Button>
        <Link to="/prompt">Continue as participant</Link>
      </div>
    </main>
  );
  return children(user.id);
}
