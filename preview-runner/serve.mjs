import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "dist");
const headerFile = await readFile(path.join(root, "_headers"), "utf8");
const csp = headerFile.match(/Content-Security-Policy: (.+)/)?.[1]?.trim();
if (!csp) throw new Error("Build the preview runner before starting its local server.");
const types = new Map([[".html", "text/html; charset=utf-8"], [".js", "text/javascript; charset=utf-8"]]);
const server = http.createServer(async (req, res) => {
  if (!(["GET", "HEAD"].includes(req.method))) { res.writeHead(405, { Allow: "GET, HEAD" }); res.end(); return; }
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname); } catch { res.writeHead(400); res.end(); return; }
  const relative = pathname === "/" ? "index.html" : pathname.slice(1);
  const file = path.resolve(root, relative);
  if (!file.startsWith(`${root}${path.sep}`) && file !== path.join(root, "index.html")) { res.writeHead(404); res.end(); return; }
  try {
    if (!(await stat(file)).isFile()) throw new Error("Not a file");
    const body = await readFile(file);
    res.writeHead(200, {
      "Content-Type": types.get(path.extname(file)) || "application/octet-stream",
      "Content-Security-Policy": csp,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      "Cache-Control": "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch { res.writeHead(404, { "Cache-Control": "no-store" }); res.end(); }
});
server.listen(Number(process.env.PORT || 4174), "127.0.0.1", () => {
  console.log(`Local isolated preview runner listening on http://127.0.0.1:${server.address().port}`);
});
function close() { server.close(() => process.exit(0)); }
process.once("SIGINT", close);
process.once("SIGTERM", close);
