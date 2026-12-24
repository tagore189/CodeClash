import { test, expect } from "@playwright/test";
test("invitation survives participant sign-in and waits for explicit join", async ({ page }) => {
  let logged = false;
  let joined = false;
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/login") logged = true;
    if (path === "/api/arena/play") joined = route.request().postDataJSON().code === "X7K9PL";
    if (path === "/api/auth/me" && !logged) return route.fulfill({ status: 401, json: {} });
    const responses = {
      "/api/auth/csrf": { csrfToken: "fixture" },
      "/api/config/features": {
        data: { authenticationMode: "session-cookie", httpSessionAuthEnabled: true },
      },
      "/api/auth/me": { user: { id: "p", role: "participant", username: "Sam" } },
      "/api/auth/login": { role: "participant", redirect: "/prompt" },
      "/api/arena": { now: Date.now(), rating: 1000, rooms: [], briefs: [] },
    };
    return route.fulfill({ json: responses[path] || {} });
  });
  await page.goto("/arena#join=X7K9PL");
  await page.getByText("Sign in to continue").click();
  await page.locator("#auth-email").fill("sam@example.org");
  await page.locator('input[type="password"]').fill("fixture-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Invitation code")).toHaveValue("X7K9PL");
  expect(joined).toBe(false);
  await page.getByRole("button", { name: "Join battle" }).click();
  await expect.poll(() => joined).toBe(true);
});
