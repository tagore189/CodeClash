import { test, expect } from "@playwright/test";

for (const width of [375, 1280])
  test("participant shortcuts, saved, history and arena at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    const contest = { _id: "c", title: "City lights", difficulty: "Advanced" };
    let saved = false;
    await page.route("**/api/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/progress/saved/c") saved = route.request().postDataJSON().saved;
      const responses = {
        "/api/config/features": {
          data: { authenticationMode: "session-cookie", httpSessionAuthEnabled: true },
        },
        "/api/auth/me": { user: { id: "p", role: "participant", username: "Sam" } },
        "/api/auth/csrf": { csrfToken: "fixture" },
        "/api/progress": {
          rows: [
            {
              _id: "r",
              contest,
              status: "Submitted",
              evaluated: true,
              score: 94,
              rank: 1,
              submittedAt: new Date(),
            },
          ],
        },
        "/api/progress/source/r": { files: [{ filename: "index.html", content: "<h1>Test</h1>" }] },
        "/api/challenges": {
          data: [
            contest,
            { _id: "d", title: "Mystery", locked: true, revealAt: new Date(Date.now() + 600000) },
          ],
        },
        "/api/progress/saved": { ids: saved ? ["c"] : [] },
        "/api/progress/saved/c": { saved },
        "/api/arena": {
          now: Date.now(),
          rating: 1000,
          rooms: [],
          briefs: [{ _id: "abc", title: "Sprint", difficulty: "Beginner", minutes: 5 }],
        },
      };
      return route.fulfill({ json: responses[path] || {} });
    });
    await page.goto("/prompt");
    await expect(page.getByText("Awaiting reveal")).toBeDisabled();
    await page.getByRole("button", { name: "Save challenge" }).first().click();
    await expect(page.getByLabel("Remove bookmark")).toBeVisible();
    const menu = page.getByLabel("Sam profile menu");
    await menu.click();
    await page.locator(".cc-pop").getByText("Saved").click();
    await expect(page.getByText("Awaiting reveal")).toHaveCount(0);
    await menu.click();
    await menu.press("Escape");
    await expect(page.locator(".cc-pop")).toBeHidden();
    await menu.click();
    await page.locator(".cc-pop").getByText("Progress").click();
    await expect(page.getByText("94/100 · #1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "View code" }).click();
    await page.getByText("index.html").click();
    await expect(page.getByText("<h1>Test</h1>")).toBeVisible();
    await page.keyboard.press("Escape");
    await menu.click();
    await page.locator(".cc-pop").getByText("Battle Arena").click();
    await expect(page.getByText("Quick match", { exact: true })).toBeVisible();
  });
