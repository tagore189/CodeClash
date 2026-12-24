import { difficultyLabel } from "../lib/difficulty";
import { createElement, useEffect, useState } from "react";
import { Activity, Inbox, ShieldCheck, Trophy, Users } from "lucide-react";
import { useAuthDisplay } from "../context/authDisplay";
import { adminRequest } from "../api/admin";
import { Button, Dialog, Input } from "./ui/components";
import "../styles/Admin.css";

const views = [
  ["users", "Users", Users], ["requests", "Host requests", Inbox],
  ["contests", "Contests", Trophy], ["activity", "Activity", Activity],
];
const labels = { delete:"Delete account", recover:"Recover account", purged:"Account removed", grant: "Grant host", approve: "Approve", decline: "Decline", revoke: "Revoke host", suspend: "Suspend", restore: "Restore" };
const details = {
  delete:"Sign out all devices now. You have 30 days to recover this account before permanent removal. Contest and grading records remain.",
  recover:"Restore this account to its prior status. The user must sign in again.",
  grant: "They will be able to create contests, grade their own participants and read contact messages.",
  revoke: "Hosting access will end. Existing contests stay assigned to this account. Current sessions will close.",
  decline: "This closes the request. The participant can apply again.",
  suspend: "Current sessions will close and sign-in will be blocked until you restore access.",
  restore: "This restores sign-in with the previous role.",
};
const when = value => value ? new Date(value).toLocaleString() : "No deadline";

export default function Admin() {
  const { status, user } = useAuthDisplay();
  const [view, setView] = useState("users");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);
  const data = response?.view === view ? response.data : null;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [choice, setChoice] = useState(null);
  const [email,setEmail]=useState("");
  const [busy, setBusy] = useState(false);
  const allowed = status === "authenticated" && user?.isSuperAdmin === true;

  useEffect(() => {
    if (!allowed) return;
    let current = true;
    setResponse(null);
    setError("");
    const timer = setTimeout(() => {
      adminRequest(view + "?" + new URLSearchParams({ page, q: term.trim() }))
        .then(result => { if (current) setResponse({ view, data: result }); })
        .catch(err => { if (current) setError(err.message); });
    }, 200);
    return () => { current = false; clearTimeout(timer); };
  }, [allowed, view, page, term, revision]);

  if (status === "loading") return <p role="status">Checking access…</p>;
  if (!allowed) return <main className="admin"><h1>Restricted access</h1><p>Sign in with the designated administrator account.</p></main>;

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      if(choice.action==="delete"){
        const {startAuthentication}=await import("@simplewebauthn/browser");
        const {options,enroll}=await adminRequest("passkey/options",true,{deleteTarget:choice.row._id});
        if(enroll) throw new Error("Enroll your administrator passkey first.");
        await adminRequest("passkey/verify",true,await startAuthentication({optionsJSON:options}));
      }
      await adminRequest("users/" + choice.row._id + "/" + choice.action, true, choice.action==="delete"?{email}:{});
      setNotice(labels[choice.action] + " completed for " + choice.row.email);
      if (page > 1 && data.items.length === 1) setPage(page - 1);
      setRevision(n => n + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setEmail(""); setChoice(null);
      setBusy(false);
    }
  }

  function rowContent(row) {
    if (view === "contests") return <>
      <div><strong>{row.title}</strong><small>{row.createdBy?.email || "Unassigned"}</small></div>
      <span>{difficultyLabel(row.difficulty)}</span><span>{row.end ? "Ends " + when(row.end) : "No deadline"}</span>
    </>;
    if (view === "activity") return <>
      <div><strong>{labels[row.action] || "Account update"}</strong><small>{row.email}</small></div>
      <span>{typeof row.actor === "string" && row.actor ? "Admin · " + row.actor.slice(-6) : row.action==="purged"?"System":"Unknown admin"}</span><time>{when(row.at)}</time>
    </>;
    const self = row._id === user.id;
    const suspended = row.status === "suspended";
    const disabled = row.disabled || !row.isActive || row.status === "disabled";
    const actions = self ? [] : row.purgeAt ? (Date.parse(row.purgeAt)>Date.now()?["recover"]:[]) : disabled ? [] : suspended ? ["restore"] : view === "requests" ?
      ["approve", "decline"] : [row.role === "host" ? "revoke" : row.hostRequestedAt ? "approve" : "grant", "suspend"];
    if (!self && !row.purgeAt && row.email && view==="users") actions.push("delete");
    return <>
      <div>{row.purgeAt && <small>Removal due {when(row.purgeAt)}</small>}<strong>{row.email}</strong><small>{row.authProvider} · {row.hostRequestedAt ? "Requested " + when(row.hostRequestedAt) : "Joined " + when(row.createdAt)}</small></div>
      <span className="admin-role" data-role={row.role}>{self ? "Super admin" : row.role}{disabled ? " · Disabled" : suspended ? " · Suspended" : ""}</span>
      <div className="admin-actions">{actions.map(action =>
        <Button key={action} size="sm" variant="secondary" data-action={action} onClick={() => {setEmail("");setChoice({ row, action });}}>{labels[action]}</Button>)}</div>
    </>;
  }

  const search = view === "contests" ? "Search by contest title" : "Search by email";
  return <main className="admin">
    <header><ShieldCheck size={32} /><div><small>Super admin</small><h1>Administration</h1></div></header>
    <nav aria-label="Administration">{views.map(([key, label, Icon]) =>
      <button key={key} aria-pressed={view === key} onClick={() => {
        setView(key); setTerm(""); setPage(1); setNotice("");
      }}>{createElement(Icon, { size: 17 })}{label}{key === "requests" && data?.pending > 0 && <b>{data.pending}</b>}</button>)}</nav>
    <section>
      <div className="admin-tools"><Input id="admin-search" type="search" aria-label={search} placeholder={search} maxLength={254}
        value={term} onChange={e => { setTerm(e.target.value); setPage(1); setNotice(""); }} />
        <Button variant="secondary" onClick={() => setRevision(n => n + 1)}>Refresh</Button></div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Loading…</p>}
      {data && <>
        {!data.items.length && <p>No matching records.</p>}
        {data.items.map(row => <article key={row._id}>{rowContent(row)}</article>)}
        <div className="admin-tools"><small>{data.total} total · Page {page}</small>
          <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button size="sm" variant="secondary" disabled={page * 20 >= data.total} onClick={() => setPage(page + 1)}>Next</Button></div>
      </>}
    </section>
    <Dialog open={Boolean(choice)} title={choice ? labels[choice.action] + "?" : ""} onClose={() => { if (!busy) setChoice(null); }}>
      {choice && <><strong style={{overflowWrap:"anywhere"}}>{choice.row.email}</strong>
        <p>{details[choice.action] || details.grant}</p>
        {choice.row.authProvider === "local" && ["approve", "grant"].includes(choice.action) &&
          <p>Verify the applicant’s identity separately. Password signup does not verify email ownership.</p>}
        <Button variant="secondary" disabled={busy} onClick={() => setChoice(null)}>Cancel</Button>
        {choice.action==="delete"&&<label>Type the account email to confirm<Input name="confirm-delete" autoComplete="off" value={email} onChange={e=>setEmail(e.target.value)}/></label>}
        <Button disabled={choice.action==="delete" && email!==choice.row.email} loading={busy} onClick={confirm}>Confirm {labels[choice.action].toLowerCase()}</Button></>}
    </Dialog>
  </main>;
}
