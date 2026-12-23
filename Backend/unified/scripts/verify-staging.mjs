// Read-only checks for the two approved public staging origins. No credentials.
import assert from "node:assert/strict";

const [app, runner] = process.argv.slice(2);
for (const url of [app, runner]) {
  assert.ok(url && new URL(url).protocol === "https:" && new URL(url).origin === url,
    "Supply the exact HTTPS app and runner origins without trailing slashes");
}
assert.notEqual(app, runner, "Preview must run on its own origin");

async function get(url, status = 200) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(100000) });
  assert.equal(response.status, status, url);
  return response;
}

function checkPolicy(response, directives) {
  const policy = response.headers.get("content-security-policy");
  assert.ok(policy, "Missing enforced Content-Security-Policy");
  const rules = policy.split(";").map(rule => rule.trim().replace(/\s+/g, " "));
  for (const directive of directives) assert.ok(rules.includes(directive), "Missing " + directive);
}

const health = await get(app + "/healthz");
assert.deepEqual(await health.json(), { status: "ok" });
const { data } = await (await get(app + "/api/config/features")).json();
assert.equal(data.authenticationMode, "session-cookie");
assert.equal(data.httpSessionAuthEnabled, true);
assert.equal(data.productArenaEnabled, false);
assert.equal(data.executablePreviewOrigin, runner);
await get(app + "/api/unknown-staging-check", 404);

const page = await get(app + "/login");
assert.match(page.headers.get("strict-transport-security") || "", /max-age=31536000/);
checkPolicy(page, ["frame-src " + runner, "frame-ancestors 'none'", "script-src 'self'"]);
const html = await page.text();
assert.match(html, /id="root"/);
const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
assert.ok(script, "Missing built JavaScript bundle");
assert.match((await get(app + script)).headers.get("content-type") || "", /javascript/);

const preview = await get(runner + "/");
checkPolicy(preview, ["frame-ancestors " + app, "connect-src 'none'", "form-action 'none'", "object-src 'none'"]);
assert.equal(preview.headers.get("referrer-policy"), "no-referrer");
assert.equal(preview.headers.get("x-content-type-options"), "nosniff");
assert.match(await preview.text(), /src="\/runner.js"/);
assert.match((await get(runner + "/runner.js")).headers.get("content-type") || "", /javascript/);
console.log("Health, feature configuration, API routing, frontend assets and preview policies passed.");
