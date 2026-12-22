import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../src/models/User.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const frontend = path.join(root, "linking", "CodeClash");
const runner = path.join(root, "preview-runner");
const password = `Browser-${randomBytes(18).toString("base64url")}42`;
const email = `phase3b4-host-${process.pid}@example.test`;
const created = [];
const serviceProcesses = [];
const processRecords = [];
let browserProcess;

async function assertPortFree(port) {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => server.close(resolve));
  }).catch(() => { throw new Error(`Port ${port} is occupied; refusing to use or stop another process.`); });
}

function start(name, command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  child.label = name;
  child.output = "";
  processRecords.push({ name, pid: child.pid, stopped: false });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { child.output = `${child.output}${chunk}`.slice(-6000); });
  serviceProcesses.push(child);
  return child;
}

async function waitFor(url, child, timeoutMs = 20000) {
  const stopAt = Date.now() + timeoutMs;
  while (Date.now() < stopAt) {
    if (child.exitCode !== null) throw new Error(`${child.label} exited before becoming ready (code ${child.exitCode}).`);
    try { const response = await fetch(url); if (response.ok) return; } catch {}
    await delay(200);
  }
  throw new Error(`${child.label} did not become ready within ${timeoutMs}ms.`);
}

async function stop(child) {
  if (!child) return;
  if (child.exitCode === null) {
    child.kill();
    await Promise.race([new Promise((resolve) => child.once("exit", resolve)), delay(5000)]);
  }
  const record = processRecords.find((item) => item.pid === child.pid);
  if (record) record.stopped = child.exitCode !== null || child.signalCode !== null;
}

async function seedSyntheticHost(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await User.create({ email, username: email.split("@")[0], password: await bcrypt.hash(password, 10), role: "host" });
  } finally { await mongoose.disconnect(); }
}

async function runBrowserMode(mode, database) {
  const uri = `mongodb://127.0.0.1:27018/${database}?replicaSet=rs0`;
  await seedSyntheticHost(uri);
  const secret = randomBytes(32).toString("base64url");
  const api = start(`backend-${mode}`, process.execPath, ["src/bootstrap.js"], path.join(root, "Backend", "unified"), {
    ...process.env,
    NODE_ENV: "test",
    PORT: "5000",
    MONGO_URI: uri,
    JWT_SECRET: secret,
    CORS_ORIGINS: "http://127.0.0.1:5173",
    HTTP_SESSION_AUTH_ENABLED: mode === "session-cookie" ? "true" : "false",
    PRODUCT_ARENA_ENABLED: "false",
    IMAGE_STORAGE_PROVIDER: "local",
  });
  await waitFor("http://127.0.0.1:5000/healthz", api);
  browserProcess = start(`playwright-${mode}`, process.execPath, [path.join(frontend, "node_modules", "@playwright", "test", "cli.js"), "test", "phase3b4.spec.js"], frontend, {
    ...process.env,
    E2E_AUTH_MODE: mode,
    E2E_HOST_EMAIL: email,
    E2E_HOST_PASSWORD: password,
  });
  const code = await new Promise((resolve) => {
    const timer = setTimeout(() => { browserProcess.kill(); resolve(124); }, 180000);
    browserProcess.once("exit", (exitCode) => { clearTimeout(timer); resolve(exitCode ?? 1); });
  });
  const output = browserProcess.output;
  await stop(browserProcess);
  browserProcess = null;
  if (code !== 0) throw new Error(`Playwright ${mode} flow failed (exit ${code}). Output tail:\n${output.slice(-3000)}`);
  await stop(api);
  serviceProcesses.splice(serviceProcesses.indexOf(api), 1);
  console.log(`Playwright ${mode}: PASS; backend PID ${api.pid} stopped after the run.`);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  try { await mongoose.connection.dropDatabase(); created.push(database); }
  finally { await mongoose.disconnect(); }
}

for (const port of [27018, 5000, 5173, 4174]) if (port !== 27018) await assertPortFree(port);
try {
  const runnerBuild = spawnSync(process.execPath, ["build.mjs"], { cwd: runner, env: { ...process.env, PREVIEW_PARENT_ORIGIN: "http://127.0.0.1:5173" }, encoding: "utf8", timeout: 15000 });
  if (runnerBuild.status !== 0) throw new Error(`Runner build failed: ${runnerBuild.stderr || runnerBuild.stdout}`);
  const preview = start("preview-runner", process.execPath, ["serve.mjs"], runner, { ...process.env, PORT: "4174" });
  await waitFor("http://127.0.0.1:4174/", preview);
  const vite = start("vite", process.execPath, [path.join(frontend, "node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", "5173", "--strictPort"], frontend, process.env);
  await waitFor("http://127.0.0.1:5173/", vite);
  const suffix = `${process.pid}_${Date.now()}`;
  await runBrowserMode("legacy-bearer", `codeclash_test_browser_bearer_${suffix}`);
  await runBrowserMode("session-cookie", `codeclash_test_browser_cookie_${suffix}`);
  console.log(JSON.stringify({ result: "pass", syntheticDatabasesDropped: created, processes: processRecords }));
} finally {
  await stop(browserProcess);
  await Promise.all(serviceProcesses.map(stop));
  await mongoose.disconnect().catch(() => {});
}
