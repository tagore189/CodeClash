import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { resolve } from "node:path";

const parent = process.env.PREVIEW_PARENT_ORIGIN;
if (!parent) throw new Error("PREVIEW_PARENT_ORIGIN must be set to the exact embedding application origin");
const parsed = new URL(parent);
if (parsed.origin !== parent || !["https:", "http:"].includes(parsed.protocol) || (parsed.protocol === "http:" && !["localhost", "127.0.0.1"].includes(parsed.hostname))) {
  throw new Error("PREVIEW_PARENT_ORIGIN must be an exact HTTPS origin (loopback HTTP is allowed for local tests)");
}
const output = resolve("dist");
await mkdir(output, { recursive: true });
await Promise.all(["index.html", "runner.js"].map((name) => copyFile(new URL(`./${name}`, import.meta.url), resolve(output, name))));
const headers = `/*\n  Content-Security-Policy: default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors ${parent}; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; media-src data: blob:; frame-src blob: data:; worker-src 'none';\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n`;
await writeFile(resolve(output, "_headers"), headers, { mode: 0o600 });
console.log(`Built isolated preview runner for ${parsed.origin}`);
