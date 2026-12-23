import { test, expect } from "@playwright/test";

test("signup leads to login and only configured providers are offered", async ({ page }) => {
  let providers = {};
  await page.route("http://127.0.0.1:5173/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/config/features") return route.fulfill({ json: { data: providers } });
    if (path === "/api/auth/csrf") return route.fulfill({ json: { csrfToken: "fixture" } });
    if (path === "/api/auth/signup") return route.fulfill({ status: 202, json: {} });
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto("/signup");
  await page.locator("#signup-email").fill("participant@example.test");
  await page.locator("input[type=password]").fill("Sample-test-42");
  await expect(page.locator(".auth-social")).toHaveCount(0);
  await page.getByRole("button", { name: "Sign up for free" }).click();
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  for (const [path, provider] of [["login", "Google"], ["signup", "GitHub"]]) {
    providers = { [provider.toLowerCase() + "Enabled"]: true };
    await page.goto("/" + path);
    await expect(page.locator(".auth-social button")).toHaveCount(1);
    await page.getByRole("button", { name: provider, exact: true }).click();
    await expect(page.getByRole("alert")).toContainText(provider + " sign-in is unavailable");
  }
});

test("GitHub conflict stays visible and profile linking preserves the session", async ({ page }) => {
  let linked = false;
  let connecting = false;
  await page.addInitScript(() => localStorage.setItem("token", "fixture"));
  await page.route("https://github.com/**", route => route.fulfill({ body: "Test provider" }));
  await page.route("http://127.0.0.1:5173/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/config/features") return route.fulfill({ json: { data: { githubEnabled: true } } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { role: "host", githubLinked: linked } } });
    if (path === "/api/auth/github/link") {
      connecting = route.request().headers().authorization === "Bearer fixture";
      return route.fulfill({ json: { authUrl: "https://github.com/fixture" } });
    }
    if (path === "/api/auth/github/callback") {
      if (!connecting) return route.fulfill({ status: 409, json: { code: "GITHUB_LINK_REQUIRED", message: "Choose Connect GitHub" } });
      linked = route.request().headers().authorization === "Bearer fixture";
      return route.fulfill({ json: { linked } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/auth/github/callback?code=test&state=fixture");
  await expect(page.getByRole("alert")).toContainText("Choose Connect GitHub");
  await expect(page).toHaveURL(/\/callback$/);
  await page.getByRole("button", { name: "Sign in to connect GitHub" }).click();
  await expect(page).toHaveURL(/\/profile#github$/);
  await page.getByRole("button", { name: "Connect GitHub" }).click();
  await expect(page).toHaveURL("https://github.com/fixture");
  await page.goto("/auth/github/callback?code=test&state=fixture2");
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText("GitHub connected")).toBeVisible();
});
