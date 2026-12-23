import { test, expect } from "@playwright/test";

test("xyz is found by contest difficulty, independently of entry level", async ({ page }) => {
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    const results = {
      "/api/config/features": { data: { authenticationMode: "session-cookie", httpSessionAuthEnabled: true } },
      "/api/auth/me": { user: { id: "p", role: "participant" } },
      "/api/challenges": { data: [{ _id: "abc", title: "xyz", difficulty: "Intermediate" }] },
    };
    return route.fulfill({ json: results[path] || {} });
  });
  await page.goto("/prompt");
  await page.getByLabel("Search challenges").fill(" XYZ ");
  const filter = page.getByLabel("Contest difficulty");
  await filter.selectOption("Intermediate");
  await expect(page.getByRole("heading", { name: "xyz" })).toBeVisible();
  await page.getByRole("button", { name: "Advanced" }).click();
  await expect(page.getByRole("heading", { name: "xyz" })).toBeVisible();
  await filter.selectOption("Beginner");
  await expect(page.getByText("No challenges matched")).toBeVisible();
});
