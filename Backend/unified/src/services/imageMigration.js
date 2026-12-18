import { access } from "node:fs/promises";
import path from "node:path";

const LEGACY_REFERENCE = /^\/uploads\/images\/([A-Za-z0-9_-]+\.(?:png|jpe?g|gif|webp))$/i;

export async function planLegacyImageMigration(records, uploadsDirectory) {
  const root = path.resolve(uploadsDirectory);
  const plan = [];
  for (const record of records) {
    const reference = record?.image || record?.avatar;
    const match = typeof reference === "string" ? LEGACY_REFERENCE.exec(reference) : null;
    if (!match || record.imageAssetId || record.avatarAssetId) {
      plan.push({ id: String(record?._id || ""), action: "skip", reason: "not an unmigrated local image reference" });
      continue;
    }
    const filePath = path.resolve(root, match[1]);
    if (path.dirname(filePath) !== root) {
      plan.push({ id: String(record._id), action: "skip", reason: "path escaped upload directory" });
      continue;
    }
    try {
      await access(filePath);
      plan.push({ id: String(record._id), reference, filePath, action: "eligible" });
    } catch {
      plan.push({ id: String(record._id), reference, action: "skip", reason: "local image file is missing" });
    }
  }
  return plan;
}

export async function migrateLegacyImageRecord({ record, field, uploadsDirectory, storage, persist, approved = false }) {
  if (!approved) throw new Error("Image migration is dry-run by default; explicit approval is required");
  if (!record || !["avatar", "image"].includes(field) || typeof persist !== "function") throw new Error("Invalid image migration operation");
  const plan = await planLegacyImageMigration([record], uploadsDirectory);
  if (plan[0]?.action !== "eligible") return plan[0];
  const folder = field === "avatar" ? "codeclash/profiles" : "codeclash/challenges";
  const asset = await storage.uploadFile({ path: plan[0].filePath, mimetype: `image/${path.extname(plan[0].filePath).slice(1).replace("jpg", "jpeg")}` }, folder);
  try {
    await persist({ [`${field}AssetId`]: asset.publicId, [field]: asset.url });
    return { id: String(record._id), action: "migrated", assetId: asset.publicId };
  } catch (error) {
    await storage.deleteAsset(asset.publicId).catch(() => {});
    throw error;
  }
}
