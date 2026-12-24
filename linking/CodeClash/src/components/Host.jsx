import { difficulties, difficultyLabel } from "../lib/difficulty";
import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { Plus, Activity, Pencil, Trash2, CalendarClock } from "lucide-react";
import { getChallenges, addChallenge, deleteChallenge, updateChallenge, removeChallengeImage, reassignDeadlines } from "../api/challenges";
import { Alert, Badge, Button, Input, Select, Textarea, EmptyState } from "./ui/components";
import { ChallengeDeadline } from "./challenges/ChallengeDeadline";
import { isCompetitionEnded } from "../lib/compiler";
import HostAccess from "./HostAccess";


function localDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function ChallengeForm({ challenge, busy, save, cancel }) {
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (challenge) {
      if (fields.get("end") === localDate(challenge.end)) fields.delete("end");
      else fields.set("end", new Date(fields.get("end")).toISOString());
    } else {
      const reveal=fields.get("revealAt");
      if(reveal) fields.set("revealAt",new Date(reveal).toISOString()); else fields.delete("revealAt");
      fields.set("end", (reveal?Date.parse(reveal):Date.now()) + Number(fields.get("duration")) * 60000);
      fields.delete("duration");
    }
    if (image) fields.set("image", image);
    save(fields);
  }

  return <form className="ops-form ds-stack" onSubmit={submit}>
    <h2>{challenge ? "Edit challenge" : "Create New Challenge"}</h2>
    <label>Challenge title<Input name="title" autoFocus required maxLength={120} pattern=".*\S.*" placeholder="Challenge title" defaultValue={challenge?.title} /></label>
    <label>Description and instructions<Textarea name="description" rows={4} defaultValue={challenge?.description} maxLength={20000} placeholder="Description" /></label>
    <div className="ops-fields">
      <label>Difficulty<Select name="difficulty" required defaultValue={difficultyLabel(challenge?.difficulty) || ""}>
        <option disabled value="">Select difficulty</option>
        {difficulties.map(value => <option key={value}>{value}</option>)}
      </Select></label>
      {challenge ? <label>Deadline (local time)<Input name="end" type="datetime-local" required={!!challenge.end} defaultValue={localDate(challenge.end)} /></label>
        : <label>Duration<Select name="duration" required defaultValue="">
          <option disabled value="">Select duration</option>
          <option value="30">30 minutes</option><option value="60">1 hour</option>
          <option value="1440">1 day</option><option value="10080">1 week</option>
        </Select></label>}
    </div>
    {!challenge ? <label>Mystery reveal (optional, local time)<Input name="revealAt" type="datetime-local" min={localDate(Date.now()+60000)}/>Leave blank to open immediately. Duration starts at reveal. Only the title and schedule are public before the start.</label> : challenge.revealAt && <p>Reveal · {new Date(challenge.revealAt).toLocaleString()}</p>}
    <label>Reference image (optional, up to 5 MiB)
      <Input id="challenge-reference-image" type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={event => {
        const file = event.target.files[0];
        event.target.setCustomValidity(file?.size > 5242880 ? "Choose an image up to 5 MiB." : "");
        setImage(file);
      }} />
    </label>
    {(image || challenge?.image) && <img src={image ? preview || undefined : challenge.image} alt="Challenge reference" />}
    <div className="ops-row">
      <Button type="submit" loading={busy}>{busy ? "Saving..." : challenge ? "Save changes" : "Create Challenge"}</Button>
      <Button variant="secondary" disabled={busy} onClick={cancel}>Cancel</Button>
    </div>
  </form>;
}

function ControlCenter({ owner }) {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    try {
      const list = await getChallenges(true);
      setItems(list.filter(item => item.createdBy === owner));
      setNotice(null);
    } catch {
      setNotice({ tone: "error", message: "Unable to load challenges." });
    }
  }, [owner]);

  useEffect(() => {
    load();
    const timer = setInterval(() => tick(n => n + 1), 10000);
    return () => clearInterval(timer);
  }, [load]);

  async function mutate(action, message) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const next = await action();
      setItems(next);
      setEditing(null);
      setNotice({ tone: "success", message });
    } catch (error) {
      const data = error.response?.data;
      setNotice({ tone: "error", message: data?.message || data?.error || "Could not save changes. Try again." });
    } finally { setBusy(false); }
  }

  function replace(item) { return items.map(old => old._id === item._id ? item : old); }
  const selected = items?.find(item => item._id === editing);
  const visible = items?.filter(item =>
    (!filter || filter === (isCompetitionEnded(item.end) ? "Ended" : "Active")) &&
    [item.title, item.description].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()))
  );

  return <main className="ops">
    <header className="ops-heading">
      <div><p className="ops-kicker">Host dashboard</p><h1>Challenge management</h1></div>
      <Button disabled={!items || busy || !!editing} onClick={() => { setNotice(null); setEditing("new"); }}>
        <Plus size={18} />New challenge
      </Button>
    </header>
    {notice && <Alert tone={notice.tone}>{notice.message}</Alert>}
    {editing && <ChallengeForm key={editing} challenge={selected} busy={busy}
      cancel={() => setEditing(null)}
      save={fields => mutate(async () => selected
        ? replace(await updateChallenge(editing, fields))
        : [await addChallenge(fields), ...items], selected ? "Challenge updated." : "Challenge created.")} />}
    {!items ? notice ? <Button onClick={load}>Retry</Button> : <p role="status">Loading challenges...</p> :
      <>
        <div className="ops-fields">
          <label>Search challenges<Input id="host-challenge-search" type="search" placeholder="Title or description" value={search} onChange={e => setSearch(e.target.value)} /></label>
          <label>Status<Select id="host-status-filter" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">All statuses</option><option>Active</option><option>Ended</option>
          </Select></label>
        </div>
        <h2>Your challenges ({visible.length})</h2>
        {!visible.length && <EmptyState title={items.length ? "No matches" : "No challenges yet"} />}
        <div className="ops-list">
          {visible.map(item => <article key={item._id} className="ops-item">
            <div className="ops-row"><Badge>{isCompetitionEnded(item.end) ? "Ended" : "Active"}</Badge>
              <Badge>{difficultyLabel(item.difficulty)}</Badge><ChallengeDeadline endTime={item.end} /></div>
            <h3>{item.title}</h3>
            {item.description && <p className="ops-description">{item.description}</p>}
            {item.image && <img loading="lazy" src={item.image} alt={item.title + " reference"} />}
            <div className="ops-row">
              <Link to={"/monitor/" + item._id}><Activity size={16} />Monitor</Link>
              <Button variant="secondary" size="sm" disabled={busy || !!editing} onClick={() => {
                setNotice(null);
                setEditing(item._id);
                window.scrollTo(0, 0);
              }}><Pencil size={15} />Edit</Button>
              {item.image && <Button size="sm" variant="ghost" disabled={busy || !!editing} onClick={() => {
                if (confirm("Remove this reference image?")) mutate(async () => replace(await removeChallengeImage(item._id)), "Image removed.");
              }}>Remove image</Button>}
              <Button size="sm" variant="ghost" disabled={busy || !!editing} onClick={() => {
                if (confirm("Permanently delete " + item.title + "?")) mutate(async () => {
                  if (!await deleteChallenge(item._id)) throw new Error();
                  return items.filter(c => c !== item);
                }, "Challenge deleted.");
              }}><Trash2 size={15} />Delete</Button>
            </div>
          </article>)}
        </div>
        {!!items.length && <Button variant="secondary" disabled={busy || !!editing} onClick={() => {
          if (confirm("Reassign all your deadlines two weeks apart, starting from this week?"))
            mutate(async () => (await reassignDeadlines()).reverse(), "Deadlines reassigned.");
        }}><CalendarClock size={16} />Reassign deadlines</Button>}
      </>}
  </main>;
}

export default function Host() {
  return <HostAccess>{id => <ControlCenter key={id} owner={id} />}</HostAccess>;
}
