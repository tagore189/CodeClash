import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import http from "node:http";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { buildProductionContentSecurityPolicy } from "../../../Backend/unified/src/middleware/contentSecurityPolicy.js";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runnerRoot = path.resolve(frontendRoot, "..", "..", "preview-runner");
const freePort = async () => new Promise((resolve, reject) => {
  const server = createServer();
  server.once("error", reject);
  server.listen(0, "127.0.0.1", () => { const port = server.address().port; server.close(() => resolve(port)); });
});
const parentPort = await freePort();
const runnerPort = await freePort();
const parentOrigin = `http://127.0.0.1:${parentPort}`;
const runnerOrigin = `http://127.0.0.1:${runnerPort}`;
const build = spawnSync(process.execPath, ["build.mjs"], { cwd: runnerRoot, env: { ...process.env, PREVIEW_PARENT_ORIGIN: parentOrigin }, encoding: "utf8", timeout: 15000 });
if (build.status !== 0) throw new Error(`Preview runner build failed: ${build.stderr || build.stdout}`);
const runnerJs = await readFile(path.join(runnerRoot, "dist", "runner.js"));
const iframeCsp = (await readFile(path.join(runnerRoot, "dist", "_headers"), "utf8")).match(/Content-Security-Policy: (.+)/)?.[1]?.trim();
assert.ok(iframeCsp, "runner production CSP header is present");

const attackerDocument = `<!doctype html><body><p id="alive">preview-isolated</p><script>
try { parent.parent.document.body.dataset.previewCompromised = 'yes'; } catch {}
try { parent.parent.localStorage.setItem('preview-compromised', 'yes'); } catch {}
try { const token = parent.parent.localStorage.getItem('token'); parent.parent.postMessage({type:'codeclash:render',channelId:'00000000000000000000000000000000',document:token}, '*'); } catch {}
try { parent.parent.postMessage({type:'codeclash:ready',channelId:'00000000000000000000000000000000',privileged:true}, '*'); } catch {}
fetch('${parentOrigin}/api/should-not-run').catch(() => {});
try { const form=document.createElement('form'); form.action='${parentOrigin}/api/should-not-run'; form.method='post'; document.body.append(form); form.submit(); } catch {}
try { const link=document.createElement('a'); link.href='data:text/plain,participant-download'; link.download='attack.txt'; link.click(); } catch {}
try { top.location = '${parentOrigin}/attacker-navigation'; } catch {}
try { window.open('${parentOrigin}/attacker-popup'); } catch {}
document.body.dataset.finished = 'yes';
</script></body>`;
const servers = [];
let viteProcess;
const runnerServer = http.createServer((req, res) => {
  res.setHeader("Content-Security-Policy", iframeCsp);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  if (req.url.startsWith("/runner.js")) { res.writeHead(200, { "Content-Type": "text/javascript" }); res.end(runnerJs); return; }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end('<!doctype html><body><main id="status">Waiting</main><script src="/runner.js" defer></script>');
});
const listen = (server, port) => new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });
let browser;
try {
  await listen(runnerServer, runnerPort);
  servers.push(runnerServer);
  viteProcess = spawn(process.execPath, [path.join(frontendRoot, "node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", String(parentPort), "--strictPort"], { cwd: frontendRoot, stdio: "ignore", windowsHide: true });
  const viteReady = Date.now() + 15000;
  while (Date.now() < viteReady) {
    if (viteProcess.exitCode !== null) throw new Error(`Vite exited with code ${viteProcess.exitCode}`);
    try { if ((await fetch(`${parentOrigin}/e2e/preview-harness.html`)).ok) break; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (Date.now() >= viteReady) throw new Error("Vite harness did not become ready within 15 seconds");
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  page.on("console", (message) => { if (message.type() === "error") console.error("browser:", message.text()); });
  page.on("pageerror", (error) => console.error("pageerror:", error.message));
  const blockedRequests = [];
  const privilegedRequests = [];
  const downloads = [];
  page.on("request", (request) => { if (request.url().includes("/api/should-not-run")) privilegedRequests.push(request.url()); });
  page.on("requestfailed", (request) => { if (request.url().includes("/api/should-not-run")) blockedRequests.push(request.url()); });
  page.on("download", (download) => downloads.push(download.suggestedFilename()));
  await page.addInitScript((document) => { window.__TEST_DOCUMENT = document; localStorage.setItem("app-marker", "intact"); }, attackerDocument);
  await page.route(`${parentOrigin}/api/config/features`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { productArenaEnabled: false, httpSessionAuthEnabled: false, authenticationMode: "legacy-bearer", executablePreviewOrigin: runnerOrigin } }) }));
  await page.goto(`${parentOrigin}/e2e/preview-harness.html`);
  await page.frameLocator("iframe[title='Security test preview']").frameLocator("iframe[title='Participant code preview']").locator("#alive").waitFor();
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    document.querySelector("iframe[title='Security test preview']").contentWindow.postMessage({ type: "codeclash:initialize", channelId: "00000000000000000000000000000000", unexpected: true }, "*");
  });
  await page.waitForTimeout(100);
  await page.frameLocator("iframe[title='Security test preview']").frameLocator("iframe[title='Participant code preview']").locator("#alive").waitFor();
  const result = await page.evaluate(() => ({
    compromised: document.body.dataset.previewCompromised || null,
    appMarker: localStorage.getItem("app-marker"),
    attackerMarker: localStorage.getItem("preview-compromised"),
    url: location.href,
  }));
  assert.equal(result.compromised, null);
  assert.equal(result.appMarker, "intact");
  assert.equal(result.attackerMarker, null);
  assert.equal(result.url, `${parentOrigin}/e2e/preview-harness.html`);
  assert.equal((await page.locator("iframe[title='Security test preview']").getAttribute("sandbox")), "allow-scripts");
  assert.equal(blockedRequests.length, 0);
  assert.equal(privilegedRequests.length, 0);
  assert.deepEqual(downloads, []);
  const productionCsp = buildProductionContentSecurityPolicy({ previewOrigin: "https://preview.example.test" });
  await page.route(`${parentOrigin}/csp-enforcement-check`, (route) => route.fulfill({
    status: 200,
    contentType: "text/html",
    headers: { "Content-Security-Policy": productionCsp },
    body: `<!doctype html><body><script>document.body.dataset.inlineRan='yes'</script><script src="/csp-allowed.js"></script><iframe src="${runnerOrigin}/"></iframe></body>`,
  }));
  await page.route(`${parentOrigin}/csp-allowed.js`, (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: "document.body.dataset.allowedScript='yes'" }));
  await page.goto(`${parentOrigin}/csp-enforcement-check`);
  await page.waitForFunction(() => document.body.dataset.allowedScript === "yes");
  assert.equal(await page.locator("body").getAttribute("data-inline-ran"), null);
  assert.equal(await page.locator("body").getAttribute("data-allowed-script"), "yes");
  assert.equal(page.frames().some((frame) => frame.url() === runnerOrigin + "/"), false);
  console.log(JSON.stringify({ result: "pass", assertions: ["real React preview component", "participant cannot access app DOM/storage", "runner CSP blocks network access", "nested sandbox blocks top navigation/popups", "production CSP blocks inline scripts and unauthorized frames while allowing same-origin scripts"], vitePid: viteProcess.pid, origins: [parentOrigin, runnerOrigin] }));
} finally {
  await browser?.close();
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  if (viteProcess && viteProcess.exitCode === null) {
    viteProcess.kill();
    await Promise.race([new Promise((resolve) => viteProcess.once("exit", resolve)), new Promise((resolve) => setTimeout(resolve, 3000))]);
  }
}
