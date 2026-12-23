import { useEffect, useState } from "react";
import { csrfHeaders } from "../api/csrf";
import { Input, Button } from "./ui/components";
import "../styles/auth.css";

export default function AccountAccess() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => { window.history.replaceState(null, "", "/account-access"); }, []);
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      const res = await fetch("/api/auth/" + (token ? "complete-link" : "request-link"), {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json", ...(await csrfHeaders()) },
        body: JSON.stringify(token ? { ...fields, token } : fields),
      });
      const data = await res.json();
      setMessage(data.message || "Please try again later.");
      setDone(res.ok);
    } catch { setMessage("Request failed. Please try again."); }
    finally { setBusy(false); }
  }
  return <form className="auth-form" onSubmit={submit}>
    <h1>{token ? "Set your password" : "Verify email or reset password"}</h1>
    {!done && (token ? <label>New password · 12 characters minimum<Input name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" /></label>
      : <label>Email address<Input name="email" type="email" required autoComplete="email" /></label>)}
    {message && <p role="status">{message}</p>}
    {!done && <Button type="submit" loading={busy}>{token ? "Save password" : "Send one-time link"}</Button>}
    <a href="/login">Return to sign in</a>
  </form>;
}
