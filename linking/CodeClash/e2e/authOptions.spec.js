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
