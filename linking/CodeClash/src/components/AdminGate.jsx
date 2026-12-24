import { useEffect, useState } from "react";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { useAuthDisplay } from "../context/authDisplay";
import { adminRequest } from "../api/admin";
import { Button } from "./ui/components";
import Admin from "./Admin";

export default function AdminGate() {
  const { user, status } = useAuthDisplay();
  const [until, setUntil] = useState(0);
  const [enrolled, setEnrolled] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user?.isSuperAdmin) return;
    let active = true;
    adminRequest("passkey/status").then(data => {
      if (!active) return;
      setEnrolled(data.enrolled);
      setUntil(new Date(data.until).getTime());
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [user]);
  useEffect(() => {
    if (!until) return;
    const timeout = setTimeout(() => setUntil(0), Math.max(0, until - Date.now()));
    return () => clearTimeout(timeout);
  }, [until]);
  if (status !== "authenticated" || !user?.isSuperAdmin || until > Date.now()) return <Admin />;
  async function unlock() {
    setBusy(true);
    setError("");
    try {
      const { enroll, options } = await adminRequest("passkey/options", true);
      const response = await (enroll ? startRegistration : startAuthentication)({ optionsJSON: options });
      const result = await adminRequest("passkey/verify", true, response);
      setEnrolled(true);
      setUntil(new Date(result.until).getTime());
    } catch (err) {
      setError(err.message || "Unable to verify passkey.");
    } finally { setBusy(false); }
  }
  return <main className="admin"><h1>Administrator verification</h1>
    <p>{enrolled ? "Verify your passkey to unlock administration for 15 minutes." :
      "Sign in with Google and create a passkey on a device you control. Keep access to this passkey for future visits."}</p>
    {error && <p role="alert">{error}</p>}
    <Button loading={busy} onClick={unlock}>{enrolled ? "Verify passkey" : "Set up passkey"}</Button>
  </main>;
}
