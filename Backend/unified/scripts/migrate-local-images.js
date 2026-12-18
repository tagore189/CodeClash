import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import { getConfig } from "../src/config.js";
import Challenge from "../src/models/Challenge.js";
import Profile from "../src/models/Profile.js";
import { migrateLegacyImageRecord, planLegacyImageMigration } from "../src/services/imageMigration.js";
import { createImageStorage } from "../src/services/imageStorage.js";

const execute = process.argv.includes("--execute");
const approved = process.env.IMAGE_MIGRATION_APPROVED === "true";
const mongoUri = process.env.CODECLASH_SYNTHETIC_MONGO_URI || "";
let parsed;
try { parsed = new URL(mongoUri); } catch { throw new Error("Set CODECLASH_SYNTHETIC_MONGO_URI to an isolated local test database URI."); }
const database = parsed.pathname.slice(1);
if (!/^mongodb:$/.test(parsed.protocol) || !["127.0.0.1", "localhost"].includes(parsed.hostname)
  || parsed.port !== "27018" || parsed.username || parsed.password
  || !/^codeclash_(synthetic|test)[A-Za-z0-9_-]*$/.test(database)) {
  throw new Error("Image migration is restricted to credential-free loopback synthetic databases on port 27018.");
}
if (execute && (!approved || !["test", "development"].includes(process.env.NODE_ENV))) {
  throw new Error("Execution requires NODE_ENV=test/development and IMAGE_MIGRATION_APPROVED=true.");
}

const uploadsDirectory = fileURLToPath(new URL("../uploads/images/", import.meta.url));
await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
try {
  const [profiles, challenges] = await Promise.all([
    Profile.find({ avatar: /^\/uploads\/images\// }).select("_id avatar avatarAssetId").lean(),
    Challenge.find({ image: /^\/uploads\/images\// }).select("_id image imageAssetId").lean(),
  ]);
  const items = [
    ...profiles.map((record) => ({ model: Profile, field: "avatar", record })),
    ...challenges.map((record) => ({ model: Challenge, field: "image", record })),
  ];
  const plan = await planLegacyImageMigration(items.map(({ record }) => record), uploadsDirectory);
  if (!execute) {
    console.log(JSON.stringify({ mode: "dry-run", database, eligible: plan.filter((item) => item.action === "eligible").length, skipped: plan.filter((item) => item.action === "skip").length, plan: plan.map(({ id, reference, action, reason }) => ({ id, reference, action, reason })) }, null, 2));
  } else {
    const config = getConfig();
    if (config.imageStorage.provider !== "cloudinary") throw new Error("Execution requires Cloudinary image storage.");
    const storage = createImageStorage(config);
    const results = [];
    for (const { model, field, record } of items) {
      const result = await migrateLegacyImageRecord({
        record,
        field,
        uploadsDirectory,
        storage,
        approved,
        persist: async (values) => {
          const saved = await model.updateOne({ _id: record._id, [field]: record[field], [`${field}AssetId`]: null }, { $set: values });
          if (saved.modifiedCount !== 1) throw new Error("Image record changed during migration; uploaded asset was removed.");
        },
      });
      results.push(result);
    }
    console.log(JSON.stringify({ mode: "execute", database, migrated: results.filter((result) => result.action === "migrated").length, results }, null, 2));
  }
} finally {
  await mongoose.disconnect();
}
