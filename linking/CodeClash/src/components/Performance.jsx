import { useState, useEffect } from "react";
import { useLocation, Link } from "react-router-dom";
import { Award } from "lucide-react";
import { useAuthDisplay } from "../context/authDisplay";
import { member } from "../api/member";
import { difficulties, difficultyLabel } from "../lib/difficulty";
import { summarize } from "../lib/progress";
import { Button, Dialog, Input } from "./ui/components";

export default function Performance() {
  const { user, status } = useAuthDisplay();
  if (status === "loading") return <p>Loading…</p>;
  if (user?.role !== "participant") return <p>Sign in as a participant to view personal results.</p>;
  return <Report key={user.id} />;
}

function Report() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [term, search] = useState("");
  const [source, open] = useState(null);
  const { hash } = useLocation();
  useEffect(() => {
    member("progress")
      .then((data) => setRows(data.rows))
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (hash && rows) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, rows]);
  if (!rows) return <p role="status">{error || "Loading your results…"}</p>;
  const { finals, graded, average, best, days, badges } = summarize(rows);
  const today = Math.floor(Date.now() / 86400000);
  const trend = graded.slice(0, 20).reverse();
  const visible = finals.filter((r) =>
    (r.contest?.title || "Archived").toLowerCase().includes(term.trim().toLowerCase()),
  );
  return (
    <main className="cc-report">
      <small>PARTICIPANT / OVERVIEW</small>
      <h1>My performance</h1>
      <div className="cc-metrics">
        {[
          ["Entered", rows.length],
          ["Submitted", finals.length],
          ["Average", average],
          ["Best score", best],
        ].map(([label, n]) => (
          <section key={label}>
            {label}
            <strong>{n}</strong>
          </section>
        ))}
      </div>
      <div className="cc-pair">
        <section>
          <h2>Score trend</h2>
          <p>Latest 20 graded entries · out of 100</p>
          {!trend.length ? (
            <Link to="/prompt">Explore challenges</Link>
          ) : (
            <div className="cc-trend">
              {trend.map((r) => (
                <div key={r._id} title={(r.contest?.title || "Archived") + " · " + r.score}>
                  <span style={{ height: Math.max(1, r.score) + "%" }} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section>
          <h2>By difficulty</h2>
          {difficulties.map((d) => {
            const count = finals.filter((r) => difficultyLabel(r.contest?.difficulty) === d).length;
            return (
              <label key={d}>
                {d} · {count}
                <progress value={count} max={finals.length || 1} />
              </label>
            );
          })}
        </section>
      </div>
      <section>
        <h2>Activity</h2>
        <p>Last 52 weeks · submissions per day in UTC</p>
        <div className="cc-days">
          {Array.from({ length: 364 }, (_, i) => {
            const d = today - 363 + i,
              n = days.get(d) || 0;
            return (
              <span
                key={d}
                title={new Date(d * 86400000).toISOString().slice(0, 10) + " · " + n}
                data-level={Math.min(n, 3)}
              />
            );
          })}
        </div>
      </section>
      <section id="history">
        <h2>Submission history</h2>
        <p>Ranks reflect current grades. Tied scores share a rank.</p>
        <Input
          name="history"
          type="search"
          aria-label="Search submissions"
          placeholder="Search submissions"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        {!visible.length && <p>No matching submissions.</p>}
        {visible.map((r) => (
          <article key={r._id}>
            <div>
              <strong>{r.contest?.title || "Archived"}</strong>
              <small>
                {difficultyLabel(r.contest?.difficulty)} · {new Date(r.submittedAt).toLocaleDateString()}
              </small>
            </div>
            <span>
              {r.score == null ? "Pending" : r.score + "/100"} {r.rank && " · #" + r.rank}
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                try {
                  open(await member("progress/source/" + r._id));
                } catch (e) {
                  open({ error: e.message });
                }
              }}
            >
              View code
            </Button>
          </article>
        ))}
      </section>
      <section id="badges">
        <h2>Achievements · {badges.filter((b) => b[1]).length} / 6</h2>
        <div className="cc-badges">
          {badges.map(([title, earned, help]) => (
            <div key={title} data-earned={earned}>
              <Award size={20} />
              <strong>{title}</strong>
              <small>
                {earned ? "Earned" : "Locked"} · {help}
              </small>
            </div>
          ))}
        </div>
      </section>
      {source && (
        <Dialog open title="Submitted files" onClose={() => open(null)}>
          {source.error ||
            source.files.map((f) => (
              <details key={f.filename}>
                <summary>{f.filename}</summary>
                <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{f.content}</pre>
              </details>
            ))}
        </Dialog>
      )}
    </main>
  );
}
