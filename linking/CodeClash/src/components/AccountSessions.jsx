import { useEffect, useState } from "react";
import { csrfHeaders } from "../api/csrf";
import { Button } from "./ui/components";

export default function AccountSessions() {
  const [sessions, setSessions] = useState([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    fetch("/api/auth/sessions", { cache: "no-store" }).then(async res => {
      if (!res.ok) throw new Error();
      setSessions((await res.json()).sessions);
    }).catch(() => setMessage("Unable to list active sessions."));
  }, []);
  async function revoke() {
    try {
      const result = await fetch("/api/auth/sessions/revoke-others", { method: "POST", headers: await csrfHeaders() });
      if (!result.ok) throw new Error();
      setSessions(sessions.filter(row => row.current));
      setMessage("Other sessions closed.");
    } catch { setMessage("Unable to close sessions. Please retry."); }
  }
  return <section id="sessions" className="profile-card card-section">
    <h2 className="form-section-title">Active sessions</h2>
    {sessions.map(row => <p key={row._id}>{row.loginMethod || "Sign-in"} · {new Date(row.createdAt).toLocaleString()} {row.current && "· This session"}</p>)}
    {sessions.some(row => !row.current) && <Button variant="secondary" onClick={revoke}>Sign out other sessions</Button>}
    {message && <p role="status">{message}</p>}
  </section>;
}
