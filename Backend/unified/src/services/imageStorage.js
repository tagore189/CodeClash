import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

const CLOUDINARY_HOST = "api.cloudinary.com";
const CLOUDINARY_IMAGE_HOST = "res.cloudinary.com";
const UPLOAD_TRANSFORMATION = "c_limit,w_1600,h_1600,q_auto,fl_strip_profile";

function cloudinaryConfig(config = {}) {
  const { cloudName, apiKey, apiSecret } = config;
  if (![cloudName, apiKey, apiSecret].every((value) => typeof value === "string" && value.length > 0)) {
    throw new Error("Cloudinary storage is not configured");
  }
  return { cloudName, apiKey, apiSecret };
}

export function createCloudinaryImageStorage(config, { fetchImpl = fetch, now = () => Math.floor(Date.now() / 1000), uuid = randomUUID } = {}) {
  const credentials = cloudinaryConfig(config);
  function signature(params) {
    const payload = Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join("&");
    return createHash("sha1").update(`${payload}${credentials.apiSecret}`).digest("hex");
  }
  async function request(url, init) {
    const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(15000) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) throw new Error("Cloudinary image storage request failed");
    return payload;
  }
  return Object.freeze({
    async uploadFile(file, folder) {
      if (!file?.path || !["codeclash/profiles", "codeclash/challenges"].includes(folder)) throw new Error("Invalid image storage request");
      if (!/^image\/(?:png|jpeg|gif|webp)$/.test(file.mimetype || "")) throw new Error("Unsupported image media type");
      const bytes = await readFile(file.path);
      if (bytes.length === 0 || bytes.length > 5 * 1024 * 1024) throw new Error("Image exceeds the storage size limit");
      const publicId = `${folder}/${uuid()}`;
      const timestamp = now();
      const params = { folder, public_id: publicId, timestamp, transformation: UPLOAD_TRANSFORMATION };
      const form = new FormData();
      form.set("file", new Blob([bytes], { type: file.mimetype }));
      form.set("api_key", credentials.apiKey);
      form.set("timestamp", String(timestamp));
      form.set("folder", folder);
      form.set("public_id", publicId);
      form.set("transformation", UPLOAD_TRANSFORMATION);
      form.set("signature", signature(params));
      const payload = await request(`https://${CLOUDINARY_HOST}/v1_1/${encodeURIComponent(credentials.cloudName)}/image/upload`, { method: "POST", body: form });
      const delivery = new URL(payload.secure_url || "");
      if (delivery.protocol !== "https:" || delivery.hostname !== CLOUDINARY_IMAGE_HOST || delivery.username || delivery.password || !delivery.pathname.startsWith(`/${credentials.cloudName}/image/upload/`) || payload.public_id !== publicId) throw new Error("Cloudinary returned an unexpected image reference");
      return Object.freeze({ provider: "cloudinary", publicId, url: delivery.href });
    },
    async deleteAsset(publicId) {
      if (typeof publicId !== "string" || !/^codeclash\/(profiles|challenges)\/[a-f\d-]{36}$/i.test(publicId)) return false;
      const timestamp = now();
      const params = { public_id: publicId, timestamp };
      const form = new FormData();
      form.set("api_key", credentials.apiKey);
      form.set("timestamp", String(timestamp));
      form.set("public_id", publicId);
      form.set("signature", signature(params));
      const payload = await request(`https://${CLOUDINARY_HOST}/v1_1/${encodeURIComponent(credentials.cloudName)}/image/destroy`, { method: "POST", body: form });
      return payload.result === "ok" || payload.result === "not found";
    },
  });
}

export function createImageStorage(config, options) {
  if (config?.imageStorage?.provider === "cloudinary") return createCloudinaryImageStorage(config.imageStorage.cloudinary, options);
  return Object.freeze({ async uploadFile() { throw new Error("Local image storage is handled by the upload middleware"); }, async deleteAsset() { return false; } });
}
