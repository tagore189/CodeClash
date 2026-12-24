import { Link, useLocation, useNavigate } from "react-router-dom";
import { PrivateLobby, Invite, Players, DuelResult } from "./Duel";
import { useState, useEffect, useCallback, useRef } from "react";
import { useAuthDisplay } from "../context/authDisplay";
import { member } from "../api/member";
import { Button, Input, Select, Textarea } from "./ui/components";
import ExecutablePreview from "./ExecutablePreview";
import { difficulties } from "../lib/difficulty";

export default function Arena() {
  const { status, user } = useAuthDisplay();
  const { hash } = useLocation();
  const invite = hash.match(/^#join=([A-Z2-9]{6}|[A-F0-9]{12})$/i)?.[1].toUpperCase() || "";
  if (status === "loading") return <p>Loading…</p>;
  if (status !== "authenticated")
    return (
      <main className="cc-report">
        <section>
          <h1>{invite ? "You’re invited to battle" : "Battle Arena"}</h1>
          <p>Sign in with a participant account to create or join a room.</p>
          <Link
            to="/login"
            onClick={() => {
              try {
                sessionStorage.setItem(
                  "arenaIntent",
                  JSON.stringify({ invite, expires: Date.now() + 600000 }),
                );
              } catch {
                /* manual code entry remains available */
              }
            }}
          >
            Sign in to continue
          </Link>
          {invite && <p>Room code · {invite}</p>}
        </section>
      </main>
    );
  return <Lobby key={user.id} owner={user.role === "host"} invite={invite} />;
}

function Lobby({ owner, invite }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const load = useCallback(async () => {
    const key = ++request.current;
    try {
      const result = await member("arena");
      if (key === request.current) setData({ ...result, offset: result.now - Date.now() });
    } catch (e) {
      if (key === request.current) setError(e.message);
    }
  }, []);
  const active = data?.rooms.find((r) => !["Complete", "Grading"].includes(r.state));
  const interval = owner || !active ? 15000 : ["Ready", "Countdown"].includes(active.state) ? 1000 : 3000;
  useEffect(() => {
    load();
    const timer = setInterval(load, interval);
    return () => {
      clearInterval(timer);
    };
  }, [load, interval]);
  async function act(path, body = {}) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await member("arena/" + path, body);
      if (invite && path === "play") navigate("/arena", { replace: true });
      await load();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const history = data?.rooms.filter((r) => r.state === "Complete");
  const featured = !owner && !active && !invite && history?.[0]?.mode === "duel" ? history[0] : null;
  return (
    <main className="cc-report">
      <small>{owner ? "HOST / MATCH CONTROL" : "COMPETE / 1V1"}</small>
      <h1>Battle Arena</h1>
      {error && <p role="alert">{error}</p>}
      {!data ? (
        <p>Connecting…</p>
      ) : (
        <>
          {owner && invite && (
            <p role="alert">Join with a participant account. Hosts can manage published battles here.</p>
          )}
          {featured && <DuelResult key={featured.id} room={featured} act={act} busy={busy} featured />}
          {!owner && !active && <PrivateLobby act={act} busy={busy} invite={invite} />}
          {!owner && active && invite && (
            <p>Finish or leave your existing room before using an invitation.</p>
          )}
          {owner && (
            <section>
              <h2>Publish a battle</h2>
              <form
                className="ds-stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const fields = Object.fromEntries(new FormData(form));
                  if (await act("brief", { ...fields, minutes: Number(fields.minutes) })) form.reset();
                }}
              >
                <label>
                  Public title
                  <Input required name="title" maxLength={100} />
                </label>
                <label>
                  Hidden task and scoring criteria
                  <Textarea required name="task" maxLength={5000} rows={4} />
                </label>
                <label>
                  Difficulty
                  <Select name="difficulty">
                    {difficulties.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </Select>
                </label>
                <label>
                  Duration
                  <Select name="minutes">
                    {[5, 15, 30, 60].map((n) => (
                      <option key={n} value={n}>
                        {n} minutes
                      </option>
                    ))}
                  </Select>
                </label>
                <Button type="submit" disabled={busy}>
                  Publish battle
                </Button>
              </form>
            </section>
          )}
          {data.rooms
            .filter((r) => r.state !== "Complete")
            .map((r) => (
              <Room key={r.id} room={r} owner={owner} offset={data.offset} busy={busy} act={act} />
            ))}
          {(owner || !active) && (
            <section>
              <h2>Host-led battles</h2>
              {!owner && (
                <p>
                  Rating · {data.rating}. Quick matches are ranked. Invitations are friendly. The host grades
                  these rounds.
                </p>
              )}
              {!data.briefs.length && <p>No host-led rounds are open.</p>}
              {data.briefs.map((b) => (
                <article key={b._id}>
                  <div>
                    <strong>{b.title}</strong>
                    <small>
                      {b.difficulty} · {b.minutes} minutes
                    </small>
                  </div>
                  {owner ? (
                    <Button disabled={busy} variant="secondary" onClick={() => act("close", { id: b._id })}>
                      Close to new rooms
                    </Button>
                  ) : (
                    <div className="cc-row">
                      <Button disabled={busy} onClick={() => act("play", { mode: "ranked", brief: b._id })}>
                        Quick match
                      </Button>
                      <Button
                        disabled={busy}
                        variant="secondary"
                        onClick={() => act("play", { mode: "private", brief: b._id })}
                      >
                        Invite friend
                      </Button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          )}
          <section hidden={!!featured && history.length === 1}>
            <h2>Battle history</h2>
            {!history.length && <p>No completed battles yet.</p>}
            {history
              .filter((r) => r !== featured)
              .map((r) => {
                if (r.mode === "duel")
                  return <DuelResult key={r.id} room={r} busy={busy || !!active} act={act} />;
                const [a, b] = r.scores;
                const result =
                  a === b
                    ? "Draw"
                    : owner
                      ? a > b
                        ? "A wins"
                        : "B wins"
                      : r.scores[r.seat] > r.scores[1 - r.seat]
                        ? "Win"
                        : "Loss";
                const change = r.changes?.[r.seat];
                return (
                  <article key={r.id}>
                    <strong>{r.title}</strong>
                    <span>
                      {result} · {owner ? a + " – " + b : r.scores[r.seat] + " – " + r.scores[1 - r.seat]}
                    </span>
                    <small>
                      {r.mode} · {new Date(r.deadline).toLocaleDateString()}{" "}
                      {change != null && " · " + (change > 0 ? "+" : "") + change + " rating"}
                    </small>
                  </article>
                );
              })}
          </section>
        </>
      )}
    </main>
  );
}

function Room({ room: r, owner, offset, act, busy }) {
  const [now, setNow] = useState(Date.now);
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState("");
  const [sources, setSources] = useState(null);
  const [failed, fail] = useState("");
  const [show, setShow] = useState(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(
    0,
    Math.ceil((Date.parse(r.state === "Countdown" ? r.start : r.deadline) - now - offset) / 1000),
  );
  const live = r.state === "Live";
  return (
    <section>
      <h2>
        {r.title} · {r.state}
      </h2>
      <p>
        {r.mode} · {r.count}/2 submitted{" "}
        {r.state !== "Grading" &&
          " · " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")}
      </p>
      {r.mode === "duel" && (
        <>
          <p>
            {r.difficulty} · {r.minutes} min · Unranked
          </p>
          <Players room={r} />
        </>
      )}
      {r.code && <Invite code={r.code} />}
      {r.state === "Countdown" && <h2 role="status">Starting in {seconds}…</h2>}
      {r.rules && (
        <>
          <h3>Build {r.title}</h3>
          <p>
            Five checks worth 20 points each. Only static HTML and CSS are scored. Equal totals draw. A
            missing submission scores zero. Limit 30,000 characters and 750 less-than signs.
          </p>
          <ol>
            {r.rules.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ol>
        </>
      )}
      {!owner && ["Ready", "Waiting"].includes(r.state) && (
        <div className="cc-row">
          {r.state === "Ready" && (
            <Button disabled={r.ready || busy} onClick={() => act(r.id + "/ready")}>
              {r.ready ? "Waiting for opponent" : "I'm ready"}
            </Button>
          )}
          <Button variant="secondary" disabled={busy} onClick={() => act(r.id + "/leave")}>
            Leave room
          </Button>
        </div>
      )}
      {r.task && <p style={{ whiteSpace: "pre-wrap" }}>{r.task}</p>}
      {!owner && live && !r.submitted && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(r.id + "/submit", { source });
          }}
        >
          <p>
            Write a single HTML document with inline CSS and JavaScript. Keep this page open. Drafts are not
            saved.
          </p>
          <div className="cc-pair">
            <Textarea
              aria-label="Battle code"
              name="source"
              required
              maxLength={r.mode === "duel" ? 30000 : 100000}
              spellCheck={false}
              style={{ fontFamily: "monospace", minHeight: "21rem" }}
              value={source}
              onChange={(e) => setSource(e.target.value)}
            />
            <ExecutablePreview title="Battle preview" document={preview} style={{ height: "21rem" }} />
          </div>
          <div className="cc-row">
            <Button type="button" variant="secondary" onClick={() => setPreview(source)}>
              Run preview
            </Button>
            <Button type="submit" disabled={busy || !seconds || !source.trim()}>
              Submit final code
            </Button>
          </div>
        </form>
      )}
      {!owner && r.submitted && (
        <p role="status">
          {r.mode === "duel"
            ? "Submitted. Results appear when your opponent submits or time runs out."
            : "Submission received. Awaiting host grades."}
        </p>
      )}
      {failed && <p role="alert">{failed}</p>}
      {owner && r.state === "Grading" && !sources && (
        <Button
          onClick={async () => {
            try {
              setSources((await member("arena/" + r.id + "/review")).sources);
              fail("");
            } catch (e) {
              fail(e.message);
            }
          }}
        >
          Review submissions
        </Button>
      )}
      {owner && sources && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            act(r.id + "/grade", { scores: [Number(form.get("a")), Number(form.get("b"))] });
          }}
        >
          {sources.map((s, i) => (
            <div key={i}>
              <h3>Player {i ? "B" : "A"}</h3>
              {s ? (
                <>
                  <details>
                    <summary>Source code</summary>
                    <pre style={{ whiteSpace: "pre-wrap" }}>{s}</pre>
                  </details>
                  <Button variant="secondary" onClick={() => setShow(show === i ? null : i)}>
                    {show === i ? "Close preview" : "Run isolated preview"}
                  </Button>
                  {show === i && (
                    <ExecutablePreview document={s} title={"Player " + i} style={{ height: "18rem" }} />
                  )}
                  <label>
                    Score out of 100
                    <Input name={i ? "b" : "a"} type="number" min={0} max={100} required />
                  </label>
                </>
              ) : (
                <p>No submission · 0</p>
              )}
            </div>
          ))}
          <Button type="submit" disabled={busy}>
            Finalize scores
          </Button>
        </form>
      )}
    </section>
  );
}
