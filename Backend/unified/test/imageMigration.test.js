import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { migrateLegacyImageRecord, planLegacyImageMigration } from "../src/services/imageMigration.js";

test("legacy image migration plans local files and skips external, missing, and already migrated references", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "codeclash-migration-plan-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, "avatar.png"), "synthetic");
  const plan = await planLegacyImageMigration([
    { _id: "one", avatar: "/uploads/images/avatar.png" },
    { _id: "two", avatar: "https://example.test/avatar.png" },
    { _id: "three", image: "/uploads/images/missing.png" },
    { _id: "four", avatar: "/uploads/images/avatar.png", avatarAssetId: "cloud/id" },
  ], root);
  assert.deepEqual(plan.map(({ action }) => action), ["eligible", "skip", "skip", "skip"]);
});

test("image migration needs an explicit gate and keeps old data if persistence fails", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "codeclash-migration-run-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = path.join(root, "uploads", "images");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "avatar.png"), "synthetic");
  const record = { _id: "one", avatar: "/uploads/images/avatar.png" };
  let deleted = false;
  const storage = { uploadFile: async () => ({ publicId: "codeclash/profiles/mock", url: "https://res.cloudinary.com/mock/image/upload/mock.png" }), deleteAsset: async () => { deleted = true; } };
  await assert.rejects(migrateLegacyImageRecord({ record, field: "avatar", uploadsDirectory: folder, storage, persist: async () => {} }), /dry-run/);
  await assert.rejects(migrateLegacyImageRecord({ record, field: "avatar", uploadsDirectory: folder, storage, persist: async () => { throw new Error("synthetic db failure"); }, approved: true }), /synthetic db failure/);
  assert.equal(deleted, true);
  assert.equal(record.avatar, "/uploads/images/avatar.png");
});
