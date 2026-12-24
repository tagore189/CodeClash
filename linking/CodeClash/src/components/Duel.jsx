import { useState } from "react";
import { Link2, Copy, Swords, Users, Check, Minus, RotateCcw } from "lucide-react";
import { Button, Input, Select } from "./ui/components";
import { difficulties } from "../lib/difficulty";
import "../styles/duel.css";

export function PrivateLobby({ act, busy, invite }) {
  return (
    <div className="duel-lobby">
      <section>
        <h2>
          <Swords />
          Private battle
        </h2>
        <p>Challenge a friend to the same random HTML &amp; CSS task. Automatic scoring, no rating change.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            act("play", { mode: "duel", difficulty: f.get("difficulty"), minutes: Number(f.get("minutes")) });
          }}
        >
          <div className="duel-options">
            <label>
              Difficulty
              <Select name="difficulty">
                {difficulties.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </Select>
            </label>
            <label>
              Time limit
              <Select name="minutes" defaultValue="15">
                {[5, 10, 15, 30, 60].map((n) => (
                  <option key={n} value={n}>
                    {n} min
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <Button type="submit" disabled={busy}>
            Create private battle
          </Button>
        </form>
      </section>
      <section>
        <h2>
          <Users />
          Join a friend
        </h2>
        <p>
          {invite
            ? "Your invitation is ready. Join to see who’s waiting."
            : "Enter your friend’s six-character code. Older 12-character invites also work."}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act("play", { mode: "join", code: e.currentTarget.elements.code.value.trim().toUpperCase() });
          }}
        >
          <label>
            Room code
            <Input
              key={invite}
              name="code"
              required
              defaultValue={invite}
              autoComplete="off"
              spellCheck={false}
              maxLength={12}
              aria-label="Invitation code"
              placeholder="X7K9PL"
            />
          </label>
          <Button type="submit" variant="secondary" disabled={busy}>
            Join battle
          </Button>
        </form>
      </section>
    </div>
  );
}

export function Invite({ code }) {
  const [notice, set] = useState("");
  const url = window.location.origin + "/arena#join=" + code;
  async function copy(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      set(label + " copied");
    } catch {
      set("Copy manually · " + value);
    }
  }
  return (
    <div className="duel-invite">
      <small>Send this code or link to your opponent</small>
      <code>{code}</code>
      <div className="cc-row">
        <Button variant="secondary" onClick={() => copy(code, "Code")}>
          <Copy size={16} />
          Copy code
        </Button>
        <Button onClick={() => copy(url, "Link")}>
          <Link2 size={16} />
          Copy invite link
        </Button>
      </div>
      <span role="status">{notice}</span>
    </div>
  );
}

export function Players({ room }) {
  return (
    <div className="duel-players">
      {[0, 1].map((i) => {
        const p = room.players[i];
        return (
          <div key={i}>
            <strong>
              {p?.name || "Waiting for a friend"} {room.seat === i && " (you)"}
            </strong>
            <small>{!p ? "Share your invitation" : p.ready ? "Ready" : "Not ready"}</small>
          </div>
        );
      })}
    </div>
  );
}

export function DuelResult({ room: r, act, busy, featured = false }) {
  const me = r.seat,
    other = 1 - me;
  const delta = r.scores[me] - r.scores[other];
  return (
    <section className="duel-result">
      <small>
        PRIVATE · {r.title} · {new Date(r.start).toLocaleDateString()}
      </small>
      <div className="cc-row">
        <h2>{delta === 0 ? "Draw" : delta > 0 ? "You won" : "You lost"}</h2>
        <strong>
          {r.scores[me]} – {r.scores[other]}
        </strong>
        <span>vs {r.players[other].name}</span>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => act("play", { mode: "rematch", previous: r.id })}
        >
          <RotateCcw size={16} />
          Rematch
        </Button>
      </div>
      <details open={featured}>
        <summary>Score breakdown · 20 points per check</summary>
        <div className="duel-check">
          <small>Requirement</small>
          <small>You</small>
          <small>Rival</small>
        </div>
        {r.rules.map((label, i) => (
          <div className="duel-check" key={label}>
            {label}
            {[me, other].map((seat) =>
              r.checks[seat][i] ? (
                <Check key={seat} aria-label="Passed" />
              ) : (
                <Minus key={seat} aria-label="Missed" />
              ),
            )}
          </div>
        ))}
      </details>
      <small>Rematch uses a different task. Both players can click Rematch here or share the new code.</small>
    </section>
  );
}
