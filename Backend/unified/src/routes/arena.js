import express from "express";
import mongoose from "mongoose";
import { chooseTask, describeTask, scoreTask, result } from "../services/duels.js";
import { randomBytes, randomInt } from "node:crypto";
import User from "../models/User.js";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import { createRateLimiter, authenticatedUserKey } from "../middleware/rateLimit.js";

const id = mongoose.Schema.Types.ObjectId;
const Brief = mongoose.model(
  "BattleBrief",
  new mongoose.Schema(
    {
      host: id,
      title: String,
      task: String,
      difficulty: String,
      minutes: Number,
      revision: Number,
      open: Boolean,
    },
    { timestamps: true },
  ),
);
const schema = new mongoose.Schema(
  {
    host: id,
    brief: id,
    players: [id],
    ready: [id],
    code: String,
    mode: String,
    difficulty: String,
    minutes: Number,
    taskKey: String,
    names: [String],
    rematchOf: id,
    invited: id,
    revision: Number,
    expires: Date,
    start: Date,
    end: Date,
    closed: Boolean,
    rating: Number,
    entries: [{ player: id, source: String, at: Date, checks: [Boolean] }],
    scores: [Number],
    changes: [Number],
  },
  { timestamps: true },
);
schema.index({ code: 1 }, { unique: true });
schema.index({ players: 1, createdAt: -1 });
schema.index({ host: 1, createdAt: -1 });
const Room = mongoose.model("BattleRoom", schema);
const router = express.Router();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function inviteCode() {
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
}
const duelLimit = createRateLimiter({
  name: "battle-invites",
  windowMs: 60000,
  limit: 12,
  keyGenerator: authenticatedUserKey,
});
const host = requireRole("host"),
  participant = requireRole("participant");
const limit = createRateLimiter({
  name: "battle-actions",
  windowMs: 60000,
  limit: 30,
  keyGenerator: authenticatedUserKey,
});
const wrap = (fn) => (req, res, next) =>
  fn(req, res).catch((e) => (e instanceof Conflict ? res.status(409).json({ message: e.message }) : next(e)));
class Conflict extends Error {}
const check = (ok, msg = "Room changed. Refresh and retry.") => {
  if (!ok) throw new Conflict(msg);
};
const valid = (v) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v);
const matches = (a, b) => String(a) === String(b);
const has = (list, user) => list.some((p) => matches(p, user));
export function phase(r, now = Date.now()) {
  if (r.closed) return "Complete";
  if (!r.start) return r.expires <= now ? "Expired" : r.players.length === 1 ? "Waiting" : "Ready";
  if (r.start > now) return "Countdown";
  if (r.end <= now || r.entries.length === 2) return r.mode === "duel" ? "Complete" : "Grading";
  return "Live";
}
export function ratingDelta(a, b, x, y) {
  return Math.round(32 * ((x === y ? 0.5 : x > y ? 1 : 0) - 1 / (1 + 10 ** ((b - a) / 400))));
}
export function presentRoom(r, user, owner, brief, now) {
  const state = phase(r, now);
  const seat = r.players.findIndex((p) => matches(p, user));
  const entry = r.entries.find((e) => matches(e.player, user));
  const duel = r.mode === "duel";
  const revealed = duel && r.start && r.start <= now;
  const task = revealed ? describeTask(r.taskKey) : null;
  return {
    id: r._id,
    ...(duel
      ? {
          minutes: r.minutes,
          difficulty: r.difficulty,
          players: r.players.map((p, i) => ({ name: r.names[i], ready: has(r.ready, p) })),
          rules: task?.rules,
        }
      : {}),
    title: duel ? task?.title || "Private battle" : brief?.title,
    mode: r.mode,
    state,
    seat,
    ready: has(r.ready, user),
    readyCount: r.ready.length,
    submitted: !!entry,
    count: r.entries.length,
    deadline: r.end || r.expires,
    start: r.start,
    scores: r.scores,
    ...(duel && state === "Complete" ? result(r) : {}),
    changes: r.changes,
    code: !owner && (duel || r.mode === "private") && state === "Waiting" ? r.code : undefined,
    task: owner || (r.start && r.start <= now) ? brief?.task : undefined,
  };
}

router.use(authenticateToken, (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.get(
  "/",
  wrap(async (req, res) => {
    const user = req.user._id,
      owner = req.user.role === "host",
      now = Date.now();
    const scope = owner ? { host: user } : { players: user };
    const rooms = await Room.find({
      ...scope,
      $or: [{ start: { $ne: null } }, { expires: { $gt: new Date(now) } }],
    })
      .select("-entries.source")
      .sort(owner ? { closed: 1, createdAt: -1 } : { createdAt: -1, _id: -1 })
      .limit(60)
      .lean();
    const briefs = await Brief.find({ open: true, ...(owner ? { host: user } : {}) })
      .select("title difficulty minutes")
      .sort({ _id: -1 })
      .limit(100)
      .lean();
    const details = await Brief.find({ _id: { $in: rooms.map((r) => r.brief).filter(Boolean) } }).lean();
    const lookup = new Map(details.map((b) => [String(b._id), b]));
    res.json({
      now,
      briefs,
      rating: req.user.battleRating ?? 1000,
      rooms: rooms.map((r) => presentRoom(r, user, owner, lookup.get(String(r.brief)), now)),
    });
  }),
);
router.get(
  "/:id/review",
  host,
  wrap(async (req, res) => {
    check(valid(req.params.id));
    const room = await Room.findOne({ _id: req.params.id, host: req.user._id }).lean();
    check(room && phase(room) === "Grading");
    res.json({
      sources: room.players.map((p) => room.entries.find((e) => matches(e.player, p))?.source ?? null),
    });
  }),
);
router.post(
  "/brief",
  host,
  limit,
  wrap(async (req, res) => {
    const { title, task, minutes, difficulty } = req.body || {};
    check(
      typeof title === "string" &&
        title.trim() &&
        title.length <= 100 &&
        typeof task === "string" &&
        task.trim() &&
        task.length <= 5000 &&
        [5, 15, 30, 60].includes(minutes) &&
        ["Beginner", "Intermediate", "Advanced"].includes(difficulty),
      "Check the title, task, difficulty and duration.",
    );
    await Brief.create({ title, task, minutes, difficulty, host: req.user._id, revision: 0, open: true });
    res.json({ ok: true });
  }),
);
router.post(
  "/close",
  host,
  limit,
  wrap(async (req, res) => {
    check(valid(req.body?.id));
    await Brief.updateOne({ _id: req.body.id, host: req.user._id }, { $set: { open: false } });
    res.json({ ok: true });
  }),
);
router.post(
  "/play",
  participant,
  duelLimit,
  limit,
  wrap(async (req, res) => {
    const { mode, brief, previous, difficulty, minutes } = req.body || {};
    const code = typeof req.body?.code === "string" ? req.body.code.trim().toUpperCase() : "";
    const user = req.user._id;
    check(["join", "duel", "rematch", "private", "ranked"].includes(mode));
    if (mode === "join")
      check(
        /^(?:[A-Z2-9]{6}|[A-F0-9]{12})$/.test(code),
        "Enter a six-character room code or a host invitation code.",
      );
    else if (mode === "duel")
      check(
        ["Beginner", "Intermediate", "Advanced"].includes(difficulty) &&
          [5, 10, 15, 30, 60].includes(minutes),
        "Select a difficulty and duration.",
      );
    else if (mode === "rematch") check(valid(previous));
    else check(valid(brief));
    await mongoose.connection.transaction(async (session) => {
      const now = Date.now();
      const player = await User.findById(user).session(session);
      const prev = player.battleRoom && (await Room.findById(player.battleRoom).session(session));
      check(
        !prev || ["Expired", "Grading", "Complete"].includes(phase(prev, now)),
        "Finish or leave your current room first.",
      );
      let room;
      const rating = player.battleRating ?? 1000;
      const waiting = {
        expires: { $gt: new Date(now) },
        start: null,
        "players.1": { $exists: false },
        players: { $ne: user },
      };
      if (mode === "join") {
        room = await Room.findOne({
          ...waiting,
          mode: code.length === 6 ? "duel" : "private",
          code,
          $or: [{ invited: null }, { invited: user }],
        }).session(session);
        check(room, "This invitation is unavailable or has expired.");
      } else if (mode === "duel" || mode === "rematch") {
        let prior;
        if (mode === "rematch") {
          // Serialize simultaneous rematch requests so both players join the same room.
          prior = await Room.findOneAndUpdate(
            { _id: previous, players: user, mode: "duel" },
            { $inc: { revision: 1 } },
            { session },
          );
          check(prior && phase(prior, now) === "Complete", "Rematch unavailable.");
          room = await Room.findOne({ ...waiting, rematchOf: prior._id, invited: user }).session(session);
        }
        if (!room) {
          const level = prior?.difficulty || difficulty;
          let code = inviteCode();
          for (let i = 0; i < 4 && (await Room.exists({ code }).session(session)); i++) code = inviteCode();
          room = new Room({
            mode: "duel",
            code,
            closed: false,
            difficulty: level,
            minutes: prior?.minutes || minutes,
            taskKey: chooseTask(level, prior?.taskKey),
            rematchOf: prior?._id,
            invited: prior?.players.find((p) => !matches(p, user)),
          });
        }
      } else {
        // Serialize queue decisions per brief, including when both requests see an empty queue.
        const prompt = await Brief.findOneAndUpdate(
          { _id: brief, open: true },
          { $inc: { revision: 1 } },
          { session },
        );
        check(prompt, "Battle no longer available.");
        if (mode === "ranked") {
          check(
            !(await Room.exists({ players: user, brief, start: { $ne: null } }).session(session)),
            "Choose a new battle. Ranked matches require a task you have not played.",
          );
          const candidates = await Room.find({ ...waiting, brief, mode })
            .sort({ _id: 1 })
            .limit(20)
            .session(session);
          room = candidates.sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating))[0];
        }
        if (!room)
          room = new Room({
            host: prompt.host,
            brief,
            mode,
            code: randomBytes(6).toString("hex").toUpperCase(),
            rating,
            closed: false,
          });
      }
      if (room.mode === "duel") {
        const name = player.username?.trim();
        room.names.push(
          name && !name.includes("@") ? name.slice(0, 50) : "Player " + (room.players.length + 1),
        );
      }
      room.players.push(user);
      room.expires = new Date(now + (room.players.length === 2 ? 120000 : 600000));
      await room.save({ session });
      player.battleRoom = room._id;
      await player.save({ session, validateModifiedOnly: true });
    });
    res.json({ ok: true });
  }),
);
router.post(
  "/:id/:action",
  limit,
  wrap(async (req, res) => {
    const { id, action } = req.params,
      user = req.user._id;
    check(valid(id));
    const grade = action === "grade";
    if (req.user.role !== (grade ? "host" : "participant")) return res.sendStatus(403);
    await mongoose.connection.transaction(async (session) => {
      const room = await Room.findOne({ _id: id, ...(grade ? { host: user } : { players: user }) }).session(
        session,
      );
      check(room);
      const now = Date.now(),
        state = phase(room, now);
      if (action === "leave") {
        check(["Ready", "Waiting"].includes(state));
        room.expires = new Date(now);
      } else if (action === "ready") {
        check(state === "Ready" && !has(room.ready, user));
        room.ready.push(user);
        if (room.ready.length === 2) {
          const duration =
            room.mode === "duel" ? room.minutes : (await Brief.findById(room.brief).session(session)).minutes;
          room.start = new Date(now + 5000);
          room.end = new Date(now + 5000 + duration * 60000);
        }
      } else if (action === "submit") {
        check(state === "Live" && !room.entries.some((e) => matches(e.player, user)));
        const source = req.body?.source;
        check(
          typeof source === "string" && source.trim() && source.length <= 100000,
          "Enter up to 100,000 characters.",
        );
        if (room.mode === "duel") {
          check(
            source.length <= 30000 && (source.match(/</g) || []).length <= 750,
            "Use up to 30,000 characters and 750 markup delimiters for a private battle.",
          );
          const checks = scoreTask(room.taskKey, source);
          // Store only the verdict for host-free games. No opponent source is needed.
          room.entries.push({ player: user, checks, at: new Date(now) });
          if (room.entries.length === 2) {
            room.scores = result(room).scores;
            room.closed = true;
          }
        } else room.entries.push({ player: user, source, at: new Date(now) });
      } else if (grade) {
        check(state === "Grading");
        const scores = req.body?.scores;
        check(
          Array.isArray(scores) &&
            scores.length === 2 &&
            scores.every((n) => Number.isInteger(n) && n >= 0 && n <= 100),
          "Use whole scores from 0 to 100.",
        );
        room.scores = room.players.map((p, i) =>
          room.entries.some((e) => matches(e.player, p)) ? scores[i] : 0,
        );
        room.closed = true;
        if (room.mode === "ranked" && room.entries.length) {
          const users = await User.find({ _id: { $in: room.players } }).session(session);
          if (users.length === 2) {
            const ratings = room.players.map(
              (p) => users.find((u) => matches(u._id, p)).battleRating ?? 1000,
            );
            const delta = ratingDelta(...ratings, ...room.scores);
            room.changes = [delta, -delta];
            for (const [i, p] of room.players.entries())
              await User.updateOne(
                { _id: p },
                { $set: { battleRating: ratings[i] + room.changes[i] } },
                { session },
              );
          }
        }
      } else throw new Conflict();
      await room.save({ session });
    });
    res.json({ ok: true });
  }),
);
export default router;
