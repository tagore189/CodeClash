import { test, expect } from "@playwright/test";
import process from "node:process";
const hostEmail = process.env.E2E_HOST_EMAIL;
const hostPassword = process.env.E2E_HOST_PASSWORD;
const authenticationMode = process.env.E2E_AUTH_MODE || "legacy-bearer";
test("registration, authentication, challenge access, realtime, refresh, logout, and revocation", async ({ browser, page }) => {
  expect(hostEmail, "E2E_HOST_EMAIL must identify the synthetic seeded host").toBeTruthy();
  expect(hostPassword, "E2E_HOST_PASSWORD must identify the synthetic seeded host").toBeTruthy();
  const browserErrors = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  const hostSockets = [];
  page.on("websocket", (socket) => {
    if (socket.url().includes("/socket.io/")) hostSockets.push(socket);
  });
  const featureResponse = await page.request.get("/api/config/features");
  expect(featureResponse.ok()).toBeTruthy();
  const featurePayload = await featureResponse.json();
  expect(featurePayload.data.productArenaEnabled).toBe(false);
  expect(featurePayload.data.authenticationMode).toBe(authenticationMode);
  await page.goto("/login");
  await expect(page.getByPlaceholder("example@company.com")).toBeVisible();
  await page.getByPlaceholder("example@company.com").fill(hostEmail);
  await page.getByPlaceholder("Password").fill("incorrect-e2e-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
  await page.getByPlaceholder("Password").fill(hostPassword);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/host$/);
  await expect(page.getByRole("heading", { name: "Create New Challenge" })).toBeVisible();
  const challengeTitle = `Browser verification ${Date.now()}`;
  await page.getByPlaceholder("Challenge title").fill(challengeTitle);
  await page.getByPlaceholder("Description").fill("Synthetic Phase 3B.4 browser verification challenge.");
  await page.locator('select[name="duration"]').selectOption("30");
  await page.locator('select[name="difficulty"]').selectOption("Easy");
  const createChallengeResponse = page.waitForResponse((response) =>
    response.url().includes("/api/challenges") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create Challenge" }).click();
  const createdResponse = await createChallengeResponse;
  expect(createdResponse.status()).toBe(201);
  const createdPayload = await createdResponse.json();
  const challengeId = createdPayload.data._id;
  expect(challengeId).toBeTruthy();
  await expect(page.getByText(challengeTitle)).toBeVisible();
  const monitor = await page.context().newPage();
  const monitorSockets = [];
  const monitorFrames = [];
  monitor.on("websocket", (socket) => {
    if (!socket.url().includes("/socket.io/")) return;
    monitorSockets.push(socket);
    socket.on("framereceived", (frame) => monitorFrames.push(String(frame.payload)));
  });
  await monitor.goto(`/monitor/${challengeId}`);
  await expect(monitor.getByRole("heading").first()).toBeVisible();
  await expect.poll(() => monitorSockets.length).toBeGreaterThan(0);
  const participantContext = await browser.newContext();
  const participant = await participantContext.newPage();
  const participantSockets = [];
  participant.on("websocket", (socket) => {
    if (socket.url().includes("/socket.io/")) participantSockets.push(socket);
  });
  const participantEmail = `phase3b4-${Date.now()}@example.test`;
  const participantPassword = "Browser-test-Password-42";
  await participant.goto("/signup");
  await participant.getByPlaceholder("Email").fill(participantEmail);
  await participant.getByPlaceholder("Password").fill(participantPassword);
  await participant.getByRole("button", { name: "Sign up" }).click();
  await expect(participant.getByRole("status")).toContainText("continue by logging in");
  await participant.goto("/login");
  await participant.getByPlaceholder("example@company.com").fill(participantEmail);
  await participant.getByPlaceholder("Password").fill(participantPassword);
  await participant.getByRole("button", { name: "Log in" }).click();
  await expect(participant).toHaveURL(/\/prompt$/);
  const sessionCookies = await participantContext.cookies();
  const sessionCookie = sessionCookies.find((cookie) => cookie.name === "codeclash_session");
  if (authenticationMode === "session-cookie") {
    expect(sessionCookie).toBeTruthy();
    expect(sessionCookie.httpOnly).toBe(true);
    expect(sessionCookie.secure).toBe(true);
    expect(sessionCookie.sameSite).toBe("Lax");
    expect(await participant.evaluate(() => localStorage.getItem("token"))).toBeNull();
  } else {
    expect(await participant.evaluate(() => localStorage.getItem("token"))).toBeTruthy();
    expect(sessionCookie).toBeUndefined();
  }
  await expect(participant.getByText(challengeTitle)).toBeVisible();
  await participant.reload();
  await expect(participant).toHaveURL(/\/prompt$/);
  await expect(participant.getByText(challengeTitle)).toBeVisible();
  const challengeCard = participant.locator(".card").filter({ hasText: challengeTitle });
  await challengeCard.getByRole("button", { name: "Beginner" }).click();
  await challengeCard.getByRole("button", { name: /Join Now/ }).click();
  await expect(participant).toHaveURL(new RegExp(`/compiler/${challengeId}$`));
  await expect(participant.locator("textarea.code-editor")).toBeVisible();
  await expect.poll(() => participantSockets.length).toBeGreaterThan(0);
  await participant.locator("textarea.code-editor").fill("<h1>Live browser update</h1>");
  await expect.poll(
    () => monitorFrames.some((frame) => frame.includes("participant-code-update")),
    { timeout: 15000 },
  ).toBe(true);

  const socketCountBeforeReconnect = participantSockets.length;
  const connectionStatus = participant.locator(".connection-status");
  await expect(connectionStatus).toHaveClass(/connected/);
  await participantContext.setOffline(true);
  await expect(connectionStatus).toHaveClass(/disconnected/, { timeout: 10000 });
  await participantContext.setOffline(false);
  await expect(connectionStatus).toHaveClass(/connected/, { timeout: 20000 });
  expect(participantSockets.length).toBeGreaterThanOrEqual(socketCountBeforeReconnect);

  const participantName = participantEmail.split("@")[0];
  participant.on("dialog", (dialog) => dialog.accept());
  const submissionResponse = participant.waitForResponse((response) =>
    response.url().endsWith("/api/submissions") && response.request().method() === "POST",
  );
  await participant.getByRole("button", { name: /Submit Code/ }).click();
  expect((await submissionResponse).status()).toBe(201);
  await expect(participant).toHaveURL(/\/leaderboard$/);

  const participantRow = monitor.getByRole("row").filter({ hasText: participantName });
  await expect(participantRow).toBeVisible({ timeout: 15000 });
  await participantRow.getByTitle("Grade Submission").click();
  const scoreInput = participantRow.locator('input[type="number"]');
  await scoreInput.fill("95");
  await scoreInput.press("Enter");
  await expect.poll(async () => {
    const response = await page.request.get("/api/leaderboard");
    const payload = await response.json();
    return payload.data.some((entry) => entry.username === participantName && entry.score === 95);
  }).toBe(true);
  await participant.reload();
  await expect(participant.getByText(participantName)).toBeVisible();
  await expect.poll(async () =>
    (await participant.locator("main").innerText()).includes("95"),
  ).toBe(true);
  const forbiddenCreate = await participant.evaluate(async () => {
    const response = await fetch("/api/challenges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "unauthorized browser challenge" }),
    });
    return response.status;
  });
  expect(forbiddenCreate).toBe(authenticationMode === "session-cookie" ? 403 : 401);
  await participant.locator('summary[aria-label*="profile menu"]').click();
  await participant.getByRole("menuitem", { name: "Log out" }).click();
  await expect(participant).toHaveURL("/");
  if (authenticationMode === "session-cookie") {
    await participantContext.addCookies([sessionCookie]);
  }
  const revokedStatus = await participant.evaluate(async () => {
    const response = await fetch("/api/auth/me", { credentials: "include" });
    return response.status;
  });
  expect(revokedStatus).toBe(401);
  expect(browserErrors).toEqual([]);
  await participantContext.close();
  await monitor.close();
});
