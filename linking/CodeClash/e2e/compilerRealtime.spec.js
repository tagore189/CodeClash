import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { Server } from "../../../Backend/unified/node_modules/socket.io/dist/index.js";

// An actual Socket.IO transport with synthetic API data; no database or
// production auth is involved. The real integration spec separately tests
// authorization, room membership, persistence, and both auth modes.
test("compiler replays the latest local edit after a transport reconnect", async ({ page }) => {
  const http = createServer();
  let acceptConnections = true;
  const io = new Server(http, {
    transports: ["polling"],
    allowRequest: (_request, callback) => callback(null, acceptConnections),
  });
  const received = [];
  let connection;
  io.on("connection", socket => {
    connection = socket;
    socket.on("join-challenge", id => received.push({ type: "join", id }));
    socket.on("code-update", payload => received.push({ type: "code", payload }));
  });
  await new Promise(resolve => http.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + http.address().port;
  const challenge = {
    _id: "fixture-reconnect",
    title: "Reconnect challenge",
    description: "Edit a page",
    end: new Date(Date.now() + 86400000).toISOString(),
    files: [{ filename: "index.html", content: "<h1>Initial template</h1>" }],
  };

  try {
    await page.route("**/socket.io/**", async route => {
      const requested = new URL(route.request().url());
      try {
        const response = await route.fetch({ url: origin + requested.pathname + requested.search });
        await route.fulfill({ response });
      } catch {
        await route.abort().catch(() => {});
      }
    });
    await page.route("http://127.0.0.1:5173/api/**", route => {
      const path = new URL(route.request().url()).pathname;
      const responses = {
        "/api/config/features": { data: { authenticationMode: "legacy-bearer" } },
        "/api/auth/csrf": { csrfToken: "synthetic-token" },
        "/api/auth/me": { user: { id: "participant-fixture", role: "participant", username: "Ada" } },
        ["/api/submissions/draft/" + challenge?._id]: { data: null },
        "/api/challenges": { data: [challenge] },
      };
      return route.fulfill({ json: responses[path] || { data: [] } });
    });
    await page.addInitScript(() => {
      if (window === window.top) Object.assign(localStorage, {
        loggedIn: "true", username: "Ada", userId: "participant-fixture", token: "synthetic-token",
      });
    });
    await page.goto("/compiler/" + challenge._id);
    const input = page.locator("textarea.cc-code-editor");
    const indicator = page.locator(".cc-connection-status");
    await expect(indicator).toHaveText("Connected");
    await expect.poll(() => received.filter(item => item.type === "join").length).toBe(1);
    expect(received.filter(item => item.type === "code")).toHaveLength(0);
    await input.fill("<h1>Before disconnect</h1>");
    await expect.poll(() => received.some(item => item.payload?.sourceFiles?.[0].content === "<h1>Before disconnect</h1>")).toBe(true);

    acceptConnections = false;
    connection.conn.close();
    await expect(indicator).toHaveText("Disconnected");
    await input.fill("<h1>First offline edit</h1>");
    await input.fill("<h1>Latest offline edit</h1>");
    await expect(page.getByLabel("Draft state")).toHaveText("Local edits");
    acceptConnections = true;
    await expect(indicator).toHaveText("Connected", { timeout: 20000 });
    await expect.poll(() => received.some(item => item.payload?.sourceFiles?.[0].content === "<h1>Latest offline edit</h1>"),
      { timeout: 15000 }).toBe(true);
    const offlineEvents = received.filter(item => item.payload?.sourceFiles?.[0].content?.includes("offline edit"));
    expect(offlineEvents.map(item => item.payload.sourceFiles[0].content)).toEqual(["<h1>Latest offline edit</h1>"]);
    await expect(page.getByLabel("Draft state")).toHaveText("Update sent (unconfirmed)");
  } finally {
    await page.goto("about:blank").catch(() => {});
    await new Promise(resolve => io.close(resolve));
  }
});
