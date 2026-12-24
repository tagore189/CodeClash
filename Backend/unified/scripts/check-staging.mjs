import { access } from "node:fs/promises";
import { createConfig } from "../src/config.js";

// Validate before the server connects or synchronizes indexes. Never print connection details.
const config = createConfig();
const app = process.env.RENDER_EXTERNAL_URL;
if (!config.isProduction || config.productArenaEnabled || !config.httpSessionAuthEnabled ||
    config.rateLimitStore !== "mongodb" || config.imageStorage.provider !== "cloudinary") {
  throw new Error("Unexpected staging mode. Check the staging Blueprint.");
}
if (!app || config.corsOrigins.length !== 1 || config.corsOrigins[0] !== app ||
    config.executablePreviewOrigin === app) {
  throw new Error("Set the exact Render application URL as CORS_ORIGINS and use a separate preview host.");
}
const target = new URL(config.mongoUri);
if (target.protocol !== "mongodb+srv:" || !target.hostname.endsWith(".mongodb.net") ||
    target.pathname !== "/codeclash_staging" || !target.username || !target.password) {
  throw new Error("Staging requires a dedicated Atlas user and the codeclash_staging database.");
}
for (const provider of [config.googleOAuth, config.githubOAuth]) {
  if (provider.enabled && new URL(provider.redirectUri).origin !== app) {
    throw new Error("OAuth callbacks must belong to this staging app.");
  }
}
await access(new URL("../../../linking/CodeClash/dist/index.html", import.meta.url));
console.log("Staging configuration and frontend entry point verified.");
