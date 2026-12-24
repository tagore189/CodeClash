import express from "express";
import User from "../models/User.js";
import Challenge from "../models/Challenge.js";
import Submission from "../models/Submission.js";
import { authenticateToken, requireRole } from "../middleware/auth.js";

const router = express.Router();
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
router.use(authenticateToken, requireRole("participant"), (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.get(
  "/saved",
  wrap(async (req, res) => {
    const user = await User.findById(req.user._id).select("+bookmarks").lean();
    res.json({ ids: user?.bookmarks || [] });
  }),
);

router.post(
  "/saved/:id",
  wrap(async (req, res) => {
    const { id } = req.params;
    if (!/^[a-f0-9]{24}$/.test(id) || typeof req.body?.saved !== "boolean") return res.sendStatus(400);
    if (req.body.saved && !(await Challenge.exists({ _id: id }))) return res.sendStatus(404);
    await User.updateOne(
      { _id: req.user._id },
      { [req.body.saved ? "$addToSet" : "$pull"]: { bookmarks: id } },
    );
    res.json({ saved: req.body.saved });
  }),
);

router.get(
  "/source/:id",
  wrap(async (req, res) => {
    if (!/^[a-f0-9]{24}$/.test(req.params.id)) return res.sendStatus(400);
    const row = await Submission.findOne({ _id: req.params.id, user: req.user._id, status: "Submitted" })
      .select("sourceFiles htmlCode cssCode jsCode")
      .lean();
    if (!row) return res.sendStatus(404);
    res.json({
      files: row.sourceFiles?.length
        ? row.sourceFiles
        : ["index.html", "styles.css", "script.js"].map((filename, i) => ({
            filename,
            content: [row.htmlCode, row.cssCode, row.jsCode][i] || "",
          })),
    });
  }),
);

router.get(
  "/",
  wrap(async (req, res) => {
    const rows = await Submission.find({ user: req.user._id })
      .select("contest status score submittedAt evaluated")
      .populate("contest", "title difficulty")
      .sort({ submittedAt: -1 })
      .lean();
    const ids = rows.filter((row) => row.contest && row.evaluated).map((row) => row.contest._id);
    // Compute tied ranks without returning any other participant's records.
    const ranks = ids.length
      ? await Submission.aggregate([
          {
            $match: {
              contest: { $in: ids },
              status: "Submitted",
              evaluated: true,
              score: { $type: "number" },
            },
          },
          {
            $setWindowFields: {
              partitionBy: "$contest",
              sortBy: { score: -1 },
              output: { rank: { $rank: {} } },
            },
          },
          { $match: { user: req.user._id } },
          { $project: { rank: 1 } },
        ])
      : [];
    const positions = new Map(ranks.map((r) => [String(r._id), r.rank]));
    res.json({
      rows: rows.map((r) => ({
        ...r,
        score: r.evaluated ? r.score : null,
        rank: positions.get(String(r._id)),
      })),
    });
  }),
);
export default router;
