import { test, expect } from "@playwright/test";

test("admin reviews a request and confirms only the selected user", async ({ page }) => {
  let approved = false;
  const user = { id: "owner", role: "host", isSuperAdmin: true, username: "Ada" };
  const row = { _id: "participant", role: "participant", email: "test@example.org", status: "active", isActive: true, authProvider: "google", hostRequestedAt: new Date().toISOString() };
  await page.addInitScript(() => localStorage.setItem("token", "fixture"));
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/admin/users/participant/approve" && route.request().method() === "POST") approved = true;
    const responses = {
      "/api/config/features": { data: { authenticationMode: "legacy-bearer" } },
      "/api/auth/me": { user },
      "/api/admin/passkey/status": { enrolled: true, until: new Date(Date.now() + 900000) },
      "/api/admin/users": { items: [row], total: 1, pending: 1 },
      "/api/admin/activity": { items: [
        { _id: "event1", actor: "1234567890abcdef12345678", action: "approve", email: row.email, at: new Date().toISOString() },
        { _id: "event2", action: "grant", email: row.email, at: new Date().toISOString() },
      ], total: 2 },
      "/api/admin/requests": { items: approved ? [] : [row], total: approved ? 0 : 1 },
    };
    return route.fulfill({ json: responses[path] || {} });
  });
  await page.goto("/admin");
  await expect(page.getByText(row.email)).toBeVisible();
  await page.getByRole("button", { name: /Host requests/ }).click();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  expect(approved).toBe(false);
  await page.getByRole("button", { name: "Confirm approve" }).click();
  await expect(page.getByText("No matching records.")).toBeVisible();
  expect(approved).toBe(true);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "Users" }).click();
  await expect(page.getByText(row.email, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Activity" }).click();
  await expect(page.getByText("Admin · 345678")).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: "Admin · 345678" })).toContainText("Approve");
  await expect(page.getByText("Unknown admin")).toBeVisible();
  await page.getByRole("button", { name: "Users" }).click();
  await expect(page.getByRole("button", { name: "Suspend" })).toBeVisible();
});
