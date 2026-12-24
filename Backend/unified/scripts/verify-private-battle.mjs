// Local-only smoke test. Requires the frontend build and a disposable loopback replica set.
import { chromium } from "../../../linking/CodeClash/node_modules/playwright/index.mjs";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import User from "../src/models/User.js";
const origin = "http://localhost:5173";
Object.assign(process.env, {
  NODE_ENV: "test",
  MONGO_URI: "mongodb://127.0.0.1:27018/?replicaSet=rs0",
  HTTP_SESSION_AUTH_ENABLED: "true",
  JWT_SECRET: randomBytes(40).toString("hex"),
  CORS_ORIGINS: origin,
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
});
const { createUnifiedServer } = await import("../src/appServer.js");
const { getConfig } = await import("../src/config.js");
const { createSession } = await import("../src/security/sessionService.js");
const { server, io } = createUnifiedServer({ config: getConfig() });
await mongoose.connect(process.env.MONGO_URI, {
  dbName: "cc_duel_" + randomBytes(12).toString("hex"),
  serverSelectionTimeoutMS: 5000,
});
let browser;
try {
  await new Promise((resolve, reject) => server.once("error", reject).listen(5173, "127.0.0.1", resolve));
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const pages = [];
  for (const [i, username] of ["Mira", "Leon"].entries()) {
    const u = await User.create({
      username,
      googleId: "test" + i,
      role: "participant",
      email: "duel" + i + "@example.org",
    });
    const p = await browser.newPage({ viewport: { width: i ? 375 : 1280, height: 850 } });
    p.setDefaultTimeout(16000);
    const { token } = await createSession(u.id, "google");
    await p.context().addCookies([{ name: "codeclash_session", value: token, url: origin, httpOnly: true }]);
    pages.push(p);
  }
  const [a, b] = pages;
  const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
  await a.goto(origin + "/arena");
  await click(a, "Create private battle");
  const code = await a.locator(".duel-invite code").innerText();
  assert.match(code, /^[A-Z2-9]{6}$/);
  await b.goto(origin + "/arena#join=" + code);
  await b.locator('input[name="code"]').waitFor();
  assert.equal(await b.locator('input[name="code"]').inputValue(), code);
  assert(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await click(b, "Join battle");
  await a.getByText("Leon", { exact: true }).waitFor();
  await b.getByText("Mira", { exact: true }).waitFor();
  await Promise.all(pages.map((p) => click(p, "I'm ready")));
  await Promise.all(pages.map((p) => p.getByLabel("Battle code").waitFor()));
  const rules = await a.locator("ol").innerText();
  assert.equal(rules, await b.locator("ol").innerText());
  const title = rules.match(/“(.+)”/)[1];
  await a.getByLabel("Battle code").fill("<h1>" + title + "</h1>");
  await b.getByLabel("Battle code").fill("<p>Test</p>");
  await Promise.all(pages.map((p) => click(p, "Submit final code")));
  await a.getByText("You won", { exact: true }).waitFor();
  await b.getByText("You lost", { exact: true }).waitFor();
  await a.getByText("20 – 0", { exact: true }).waitFor();
  await Promise.all(pages.map((p) => click(p, "Rematch")));
  await Promise.all(pages.map((p) => p.getByRole("button", { name: "I'm ready" }).waitFor()));
  console.log("Two participants, invitation, countdown, scoring and rematch passed");
} catch (e) {
  for (const ctx of browser?.contexts() || [])
    for (const p of ctx.pages()) console.log((await p.locator("body").innerText()).slice(0, 550));
  throw e;
} finally {
  await browser?.close();
  await new Promise((resolve) => io.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
