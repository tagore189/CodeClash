import { test, expect } from "@playwright/test";

for (const role of ["participant", "host"]) {
  test("host intent survives signup and login for " + role, async ({ page }) => {
    const user = { id: "fixture", role, username: "Test" };
    await page.route("http://127.0.0.1:5173/api/**", route => {
      const responses = {
        "/api/config/features": { data: { authenticationMode: "legacy-bearer" } },
        "/api/auth/csrf": { csrfToken: "fixture" },
        "/api/auth/login": { role, token: "fixture", redirect: role === "host" ? "/host" : "/prompt" },
        "/api/auth/me": { user },
      };
      return route.fulfill({ json: responses[new URL(route.request().url()).pathname] || { data: [] } });
    });
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("postAuthRedirect", "/prompt"));
    await page.getByRole("button", { name: "Host a Contest" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to host" })).toBeVisible();
    await page.getByRole("link", { name: "Create account" }).click();
    await page.locator("#signup-email").fill("test@example.test");
    await page.locator("input[type=password]").fill("Fixture-test123");
    await page.getByRole("button", { name: "Sign up for free" }).click();
    await page.getByRole("button", { name: "Log in" }).click();
    await page.locator("#auth-email").fill("test@example.test");
    await page.locator("input[type=password]").fill("Fixture-test123");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/host$/);
    if (role === "host") {
      await expect(page.getByRole("button", { name: "New challenge" })).toBeVisible();
    } else {
      await expect(page.getByRole("alert")).toHaveText("Host access is required.");
      await page.getByRole("button", { name: "Switch account" }).click();
      await expect(page.getByRole("heading", { name: "Sign in to host" })).toBeVisible();
    }
  });
}

for (const provider of ["Google", "GitHub"]) {
  test("host intent takes priority over stale join after " + provider, async ({ page }) => {
    const name = provider.toLowerCase();
    const user = { id: "fixture", role: "host" };
    const origin = provider === "Google" ? "https://accounts.google.com" : "https://github.com";
    await page.route(origin + "/**", route => route.fulfill({ contentType: "text/html", body: "Test provider" }));
    await page.route("http://127.0.0.1:5173/api/**", route => {
      const responses = {
        "/api/config/features": { data: { [name + "Enabled"]: true, authenticationMode: "legacy-bearer" } },
        "/api/auth/csrf": { csrfToken: "fixture" },
        ["/api/auth/" + name]: { authUrl: origin + "/fixture" },
        ["/api/auth/" + name + "/callback"]: { user, token: "fixture", redirect: "/host" },
        "/api/auth/me": { user },
      };
      return route.fulfill({ json: responses[new URL(route.request().url()).pathname] || { data: [] } });
    });
    await page.goto("/login?host=1");
    await page.evaluate(() => localStorage.setItem("postAuthRedirect", "/prompt"));
    await page.getByRole("button", { name: provider, exact: true }).click();
    await expect(page).toHaveURL(origin + "/fixture");
    await page.goto("/auth/" + name + "/callback?state=test&code=test");
    await expect(page.getByRole("button", { name: "New challenge" })).toBeVisible();
  });
}

test("hosts have three difficulty choices and can edit legacy contests", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("token", "fixture"));
  await page.route("**/api/**", route => {
    const responses = {
      "/api/config/features": { data: { authenticationMode: "legacy-bearer" } },
      "/api/auth/me": { user: { id: "owner", role: "host" } },
      "/api/challenges/mine": { data: ["Easy", "Medium", "Hard"].map((difficulty, i) => ({
        _id: String(i + 1), createdBy: "owner", title: "Contest " + i, difficulty,
      })) },
    };
    return route.fulfill({ json: responses[new URL(route.request().url()).pathname] || {} });
  });
  await page.goto("/host");
  await page.getByRole("button", { name: "New challenge" }).click();
  const select = page.locator('select[name="difficulty"]');
  const levels = ["Beginner", "Intermediate", "Advanced"];
  await expect(select.locator("option:enabled")).toHaveText(levels);
  await expect(page.locator(":is(input, select, textarea):not([id]):not([name])")).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel" }).click();
  for (const [index, level] of levels.entries()) {
    await page.getByRole("article").filter({ hasText: "Contest " + index }).getByRole("button", { name: "Edit" }).click();
    await expect(select).toHaveValue(level);
    await page.getByRole("button", { name: "Cancel" }).click();
  }
});
