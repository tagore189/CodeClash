import { compareEntries } from "../lib/similarity.js";
import "../styles/CompilerWorkspace.css";
import { memo, useLayoutEffect, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RefreshCcw, Trophy, Activity, Code2, Pencil } from "lucide-react";
import { buildWorkspacePreview } from "../lib/workspacePreview";
import { getSubmissions, getSubmissionFiles, gradeSubmission } from "../api/leaderboard";
import { getChallengeById } from "../api/challenges";
import { createRealtimeSocket } from "../api/realtimeSocket";
import { LEVELS } from "../lib/compiler";
import { Alert, Badge, Button, EmptyState, Input, Select } from "./ui/components";
import { ChallengeDeadline } from "./challenges/ChallengeDeadline";
import { ConnectionStatus } from "./compiler/ConnectionStatus";
import { PreviewPanel } from "./compiler/PreviewPanel";

function useRoom(challengeId) {
  const [connected, setConnected] = useState(false);
  const [live, setLive] = useState({});
  const [error, setError] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    if (!challengeId) return;
    let cancelled = false;
    let socket;
    function connect() {
      setConnected(true);
      setError("");
      socket.emit("join-challenge", challengeId);
    }
    function disconnect() {
      setConnected(false);
      setLive({});
    }
    function invalidate() {
      socket.close();
      localStorage.removeItem("loggedIn");
      localStorage.removeItem("token");
      navigate("/login", { replace: true });
    }
    function update(event) {
      if (!event?.userId || (event.challengeId && event.challengeId !== challengeId)) return;
      setLive(previous => ({
        ...previous,
        [event.userId]: { ...previous[event.userId], ...event },
      }));
    }
    const listeners = {
      connect, disconnect, "session-invalid": invalidate,
      "participant-code-update": update, "participant-preview-update": update,
      "error-message": data => setError(data?.message || "Room unavailable."),
      connect_error: () => setError("Unable to connect to live updates."),
    };
    // Defer creation until after Strict Mode's probe cleanup.
    Promise.resolve().then(async () => {
      if (cancelled) return;
      const client = await createRealtimeSocket();
      if (cancelled) return client?.close();
      if (!client) return;
      socket = client;
      for (const [name, fn] of Object.entries(listeners)) socket.on(name, fn);
      if (socket.connected) connect();
    }).catch(() => { if (!cancelled) setError("Live updates unavailable."); });
    return () => {
      cancelled = true;
      for (const [name, fn] of Object.entries(listeners)) socket?.off(name, fn);
      socket?.close();
    };
  }, [challengeId, navigate]);
  return { connected, live, error };
}

function buildParticipantPreview(participant) {
  if (participant.previewHtml != null) return participant.previewHtml;
  const html = participant.htmlCode || "<p>No HTML available</p>";
  const css = participant.cssCode || "";
  const js = (participant.jsCode || "").replace(/<\/script/gi, "<\\/script");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:20px;font-family:system-ui,sans-serif}${css}</style></head><body>${html}<script>${js}</script></body></html>`;
}

function reviewLabel(row) {
  if (row.status === "Draft") return "Draft";
  if (row.status !== "Submitted") return "Status unknown";
  return row.score == null ? "Submitted" : row.score + " pts";
}

function ReviewDialog({ row, rows, close, grade, grading }) {
  const [comparison, setComparison] = useState("");
  const dialog = useRef(null);
  const [tab, setTab] = useState("html");
  const [snapshot, setSnapshot] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [fileIndex, setFileIndex] = useState(0);
  const needsFiles = Boolean(row.sourceNames?.length);
  const complete = snapshot && snapshot.length === row.sourceNames?.length &&
    snapshot.every((file, index) => file.filename === row.sourceNames[index]);
  const ready = !needsFiles || complete;
  useEffect(() => {
    if (!needsFiles) return;
    const controller = new AbortController();
    getSubmissionFiles(row._id, controller.signal).then(files => {
      if (!controller.signal.aborted) setSnapshot(files);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    });
    return () => controller.abort();
  }, [needsFiles, row._id]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);
  useEffect(() => {
    if (grading && ready) dialog.current.querySelector("input")?.focus();
  }, [grading, ready]);

  async function submit(event) {
    event.preventDefault();
    if (!ready || busy || row.status !== "Submitted") return;
    setBusy(true);
    setError("");
    try {
      await grade(row._id, event.currentTarget.elements.score.valueAsNumber);
    } catch (err) {
      setError(err.status === 403 ? "You cannot grade this submission." :
        err.status === 404 ? "Submission unavailable." : "Score could not be saved. Try again.");
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="ds-dialog ops-review" aria-labelledby="ops-participant"
    onCancel={event => busy ? event.preventDefault() : close()}>
    <div className="ops-heading">
      <div><p className="ops-kicker">{row.challengeTitle} / {row.level}</p>
        <h2 id="ops-participant">{row.username}</h2></div>
      <Button variant="secondary" onClick={close} disabled={busy}>Close</Button>
    </div>
    {!ready && (loadFailed || snapshot
      ? <Alert tone="error">Could not load all files. Close and reopen this review to retry.</Alert>
      : <p role="status">Loading submission files…</p>)}
    {ready && <>
      {row.status === "Submitted" && <details><summary>Integrity review</summary>
        <p>Tab hides reported in the final editor session: {row.hiddenCount ?? "Unknown"}. These counts are self-reported and reset on reload.</p>
        <Button variant="secondary" onClick={() => setComparison(compareEntries(row, rows))}>Compare primary files</Button>
        <p role="status">{comparison}</p><small>Sampled code includes shared templates. Review the source before drawing conclusions.</small>
      </details>}
      {snapshot ? <>
        <div className="ops-row">
          <Select id="review-submitted-file" aria-label="Submitted file" value={fileIndex} style={{ minWidth: 0, maxWidth: "100%" }}
            onChange={event => { setFileIndex(Number(event.target.value)); setTab("source"); }}>
            {snapshot.map((file, index) =>
              <option key={file.filename} value={index}>{file.filename}</option>)}
          </Select>
          <Button size="sm" variant="secondary" aria-pressed={tab === "preview"}
            onClick={() => setTab(tab === "preview" ? "source" : "preview")}>
            {tab === "preview" ? "View source" : "Preview"}
          </Button>
        </div>
        {tab === "preview"
          ? <PreviewPanel document={buildWorkspacePreview(Object.fromEntries(
              snapshot.map(file => [file.filename, file.content])))} />
          : <pre tabIndex={0}><code>{snapshot[fileIndex].content || "Empty file"}</code></pre>}
      </> : <>
        <div className="ops-row">
          {["html", "css", "js", "preview"].map(name =>
            <Button key={name} size="sm" variant={name === tab ? "primary" : "secondary"}
              aria-pressed={tab === name} onClick={() => setTab(name)}>{name === "preview" ? "Preview" : name.toUpperCase()}</Button>)}
        </div>
        {tab === "preview" ? <PreviewPanel document={buildParticipantPreview(row)} /> :
          <pre tabIndex={0}><code>{row[tab + "Code"] || "No code in this file"}</code></pre>}
      </>}
      {row.status !== "Submitted" ? <Badge>{reviewLabel(row)}</Badge> :
        <form className="ops-row" onSubmit={submit}>
          <label>Score (0–100)<Input name="score" type="number" min="0" max="100" step="any"
            defaultValue={row.score ?? ""} required disabled={busy} /></label>
          <Button type="submit" loading={busy}>{busy ? "Saving..." : "Save score"}</Button>
        </form>}
    </>}
    {error && <Alert tone="error">{error}</Alert>}
  </dialog>;
}

const SubmissionRow = memo(function SubmissionRow({ row, rank, open }) {
  return <article className="ops-submission">
    <div>
      <h3>{rank && <span className="ops-rank">#{rank} </span>}{row.username}</h3>
      <p>{row.challengeTitle} · {row.level}</p>
      {row.status === "Submitted" && row.submittedAt && <small>{new Date(row.submittedAt).toLocaleString()}</small>}
      {row.timestamp && <small>Last update {new Date(row.timestamp).toLocaleTimeString()}</small>}
    </div>
    <div className="ops-row">
      <Badge>{reviewLabel(row)}</Badge>
      <Button variant="secondary" size="sm" onClick={() => open({ userId: row.userId, id: row._id })}><Code2 size={16} />Review</Button>
      {row.status === "Submitted" &&
        <Button size="sm" onClick={() => open({ userId: row.userId, id: row._id, grading: true })}><Pencil size={15} />{row.score == null ? "Grade" : "Edit score"}</Button>}
    </div>
  </article>;
});

export default function ReviewWorkspace({ ranked, challengeId, level, search = "" }) {
  const [rows, setRows] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [term, setTerm] = useState(search);
  const [filter, setFilter] = useState(LEVELS.includes(level) ? level : "");
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const revision = useRef(0);
  const navigate = useNavigate();
  const room = useRoom(!ranked && challengeId);

  const invalidate = useCallback(() => { revision.current++; }, []);
  const refresh = useCallback(async () => {
    const version = ++revision.current;
    try {
      const list = await getSubmissions();
      if (version !== revision.current) return;
      setRows(list.filter(item => (!challengeId || item.challengeId === challengeId) &&
        (!ranked || item.status === "Submitted")));
      setError("");
    } catch (err) {
      if (version !== revision.current) return;
      if (err.status === 401) return navigate("/login", { replace: true });
      if (err.status === 403) setRows([]);
      setError(err.status === 403 ? "Host access required." : "Unable to refresh submissions.");
    }
  }, [challengeId, navigate, ranked]);

  useEffect(() => {
    let disposed = false;
    if (challengeId) getChallengeById(challengeId).then(item => {
      if (!disposed) setChallenge(item);
    }).catch(() => { if (!disposed) setChallenge(null); });
    refresh();
    const interval = setInterval(refresh, 10000);
    return () => { disposed = true; invalidate(); clearInterval(interval); };
  }, [challengeId, refresh, invalidate]);

  async function grade(id, score) {
    try {
      await gradeSubmission(id, score);
      setSelected(null);
      setNotice("Score saved.");
      await refresh();
    } catch (err) {
      if (err.status === 401) navigate("/login", { replace: true });
      throw err;
    }
  }

  // One room per mounted route. Never merge live data into finalized work.
  const submissions = useMemo(() => {
    const byUser = new Set();
    const result = (rows || []).map(row => {
      byUser.add(row.userId);
      const event = room.live[row.userId];
      return row.status === "Draft" && event ? { ...row, ...event } : row;
    });
    for (const event of Object.values(room.live)) {
      if (!byUser.has(event.userId) && event.level) {
        result.push({ ...event, status: "Draft", _id: "live-" + event.userId, challengeTitle: challenge?.title });
      }
    }
    return result;
  }, [rows, room.live, challenge]);

  const active = submissions.find(row => row._id === selected?.id ||
    (challengeId && selected?.userId && row.userId === selected.userId));
  const matches = submissions.filter(row => (!filter || row.level === filter) &&
    row.username.toLowerCase().includes(term.trim().toLowerCase()));
  const groups = ranked ? LEVELS.filter(name => !filter || name === filter).map(name => ({
    name, records: matches.filter(row => row.level === name).sort((a,b) => (b.score ?? 0) - (a.score ?? 0)),
  })) : [{ name: "Submissions", records: matches }];
  const graded = submissions.filter(row => row.score != null && row.status === "Submitted");
  const average = graded.length ? (graded.reduce((sum, row) => sum + row.score, 0) / graded.length).toFixed(1) : null;

  return <main className="ops">
    <header className="ops-heading">
      <div><p className="ops-kicker">{ranked ? "Host leaderboard" : "Live monitoring"}</p>
        <h1>{challenge?.title || (challengeId ? "Challenge submissions" : ranked ? "Results by level" : "All submissions")}</h1></div>
      <div className="ops-row">
        <Link to="/host">Challenges</Link>
        {challengeId && !ranked && <Link to="/monitor">All submissions</Link>}
        {ranked ? <Link to={challengeId ? "/monitor/" + challengeId : "/monitor"}><Activity size={16} />Monitor</Link>
          : <Link to="/leaderboard/host" state={{ challengeId, level: filter, search: term }}><Trophy size={16} />Leaderboard</Link>}
        <Button size="sm" variant="secondary" onClick={refresh}><RefreshCcw size={15} />Refresh</Button>
      </div>
    </header>
    <div className="ops-row">
      {challengeId && !ranked && <ConnectionStatus isConnected={room.connected} />}
      {challenge && <ChallengeDeadline endTime={challenge.end} />}
      {rows && <><Badge>{submissions.length} records</Badge><Badge>{graded.length} graded</Badge>
        {average && <Badge>Average {average}</Badge>}</>}
    </div>
    {(error || room.error) && <Alert tone="error">{error || room.error}</Alert>}
    {notice && <Alert tone="success">{notice}</Alert>}
    <div className="ops-fields">
      <label>Find a participant<Input id="review-participant-search" type="search" placeholder="Username" value={term} onChange={e => setTerm(e.target.value)} /></label>
      <label>Level<Select id="review-level" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All levels</option>{LEVELS.map(name => <option key={name}>{name}</option>)}
      </Select></label>
    </div>
    {!rows && !error && <p role="status">Loading submissions...</p>}
    {rows && groups.map(({ name, records }) => <section key={name}>
      <h2>{name}</h2>
      {records.length ? <div className="ops-list">{records.map((row, index) =>
        <SubmissionRow key={row._id} row={row} rank={ranked ? index + 1 : null} open={setSelected} />)}</div> :
        <EmptyState title={term ? "No matching participants" : "No submissions yet"} />}
    </section>)}
    {/* A live draft gains a database ID during polling. Keep the host's tab
        until finalization, then mount a fresh review for the saved files. */}
    {active && <ReviewDialog rows={rows} key={active.status === "Draft" ? "draft:" + selected.id : active.status + ":" + active._id} row={active} grading={selected.grading} close={() => setSelected(null)} grade={grade} />}
  </main>;
}
