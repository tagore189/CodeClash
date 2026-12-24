import { test, expect } from "@playwright/test";

const challenge = {
  _id: "c1", createdBy: "h1", title: "Build a responsive portfolio", difficulty: "Medium",
  description: "Create a portfolio with a project gallery and a responsive navigation menu.",
  end: new Date(Date.now() + 86400000).toISOString(),
};
const rows = ["Ada", "Mira", "Leo", "Sam", "Jordan"].map((username, i) => ({
  _id: "s" + i, username, user: { _id: "p" + i, username }, contest: challenge,
  level: "Beginner", htmlCode: "<h1>" + username + "</h1>", cssCode: "h1 { color: indigo; }",
  status: i === 4 ? "Draft" : "Submitted", score: i < 3 ? 98 - i * 5 : null,
  submittedAt: i === 4 ? null : "2026-12-01T09:30:00.000Z",
}));

async function fixtures(page, theme, forceParticipant = false) {
  await page.addInitScript(({ theme, forceParticipant }) => {
    if (window !== window.top) return;
    localStorage.setItem("codeclash-theme", theme);
    if (["/login", "/signup", "/", "/about", "/terms", "/contact"].includes(location.pathname) ||
        location.pathname.startsWith("/auth/")) localStorage.clear();
    else Object.assign(localStorage, { loggedIn: "true", userType: forceParticipant ? "host" : "participant" });
    localStorage.setItem("codeclash-theme", theme);
  }, { theme, forceParticipant });
  await page.route("http://127.0.0.1:5173/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    const host = !forceParticipant && /^\/(host|monitor|leaderboard\/)/.test(new URL(page.url()).pathname);
    const data = {
      "/api/config/features": { data: { productArenaEnabled: false, authenticationMode: null } },
      "/api/auth/me": { user: { id: host ? "h1" : "p1", role: host ? "host" : "participant", username: host ? "Host" : "Ada" } },
      "/api/auth/csrf": { csrfToken: "fixture" },
      "/api/profile/me": { username: "Ada", email: "ada@example.test" },
      "/api/challenges": { data: [challenge] },
      "/api/submissions": { data: rows },
      "/api/leaderboard": { data: rows.slice(0, 4).map(row => ({ ...row, score: row.score ?? 75, status: "graded" })) },
    };
    return route.fulfill({ status: data[path] ? 200 : 400, json: data[path] || {} });
  });
}

const pages = {
  "/": "home", "/about": "about", "/terms": "terms", "/contact": "contact",
  "/login": "login", "/signup": "signup", "/prompt": "participant", "/profile": "profile",
  "/leaderboard": "leaderboard", "/host": "host", "/monitor": "monitor-all", "/monitor/c1": "monitor",
  "/leaderboard/host": "results", "/leaderboard/Beginner": "level", "/missing": "missing",
  "/auth/callback": "callback", "/auth/google/callback": "google", "/auth/github/callback": "github",
  "/product-arena": "gate", "/product-arena/host": "gate", "/product-arena/host/new": "gate",
  "/product-arena/host/c1/edit": "gate", "/product-arena/host/c1/submissions": "gate",
  "/product-arena/c1": "gate", "/product-arena/c1/submit": "gate",
};
const destination = "../../docs/ui-redesign/final-screenshots/";
for (const [width, theme] of [[320,"light"],[390,"dark"],[768,"system"],[1024,"light"],[1440,"dark"]]) {
  test("route boundaries " + width + " " + theme, async ({ page }) => {
    test.setTimeout(150000);
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await fixtures(page, theme);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    for (const [path, name] of Object.entries(pages)) {
      await page.goto(path);
      await expect(page.locator("h1").first(), path).toBeVisible();
      if (name === "gate") await expect(page.locator("h1")).toHaveText("Product Arena unavailable");
      if (["callback", "google", "github"].includes(name)) await expect(page.getByRole("alert")).toBeVisible();
      if (["results", "level", "monitor", "monitor-all"].includes(name)) await expect(page.getByRole("article").first()).toBeVisible();
      if (["participant","host"].includes(name)) await expect(page.getByText(challenge.title, { exact: true })).toBeVisible();
      if (name === "leaderboard") await expect(page.locator("tbody tr")).toHaveCount(1);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme === "system" ? "light" : theme);
      await page.evaluate(() => document.fonts.ready);
      const issues = await page.evaluate(() => {
        const bad = [];
        for (const el of document.querySelectorAll("body *")) {
          if (!(el instanceof HTMLElement) || el.closest("dialog:not([open]), .cc-skip-link, .visually-hidden, .sr-only, details:not([open]) .ds-menu-items")) continue;
          const header = el.closest("thead");
          if (header && getComputedStyle(header).clipPath === "inset(50%)" && header.offsetWidth === 1) continue;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height || (r.width === 1 && r.height === 1 && getComputedStyle(el).clip !== "auto")) continue;
          if (r.left < -1 || r.right > innerWidth + 1 ||
              (el.clientWidth && el.scrollWidth > el.clientWidth + 2 && !el.matches("input,textarea,select,pre"))) {
            bad.push([el.className || el.tagName, Math.round(r.left), Math.round(r.right), el.scrollWidth]);
          }
        }
        return bad.slice(0, 8);
      });
      expect.soft(issues, path).toEqual([]);
      await expect.soft(page.locator("body"), path).not.toContainText("Page unavailable");
      if ([390,1440].includes(width) && ["home","participant","host","monitor","results","leaderboard","profile","login"].includes(name)) {
        await page.screenshot({ path: destination + name + "-" + width + ".png", fullPage: true });
        if (name === "monitor") {
          await page.getByRole("button", { name: "Grade", exact: true }).click();
          await expect(page.getByRole("spinbutton")).toBeFocused();
          await page.screenshot({ path: destination + "grading-" + width + ".png" });
          await page.keyboard.press("Escape");
          await expect(page.getByRole("button", { name: "Grade", exact: true })).toBeFocused();
        }
      }
    }
    expect(errors).toEqual([]);
  });
}

test("verified role overrides local hints", async ({ page }) => {
  await fixtures(page, "light", true);
  for (const route of ["/host", "/monitor/c1", "/leaderboard/host"]) {
    await page.goto(route);
    await expect(page.getByRole("alert")).toHaveText("Host access is required.");
  }
});

test("draft cannot be graded and review selection does not leak code", async ({ page }) => {
  await fixtures(page, "dark");
  await page.goto("/monitor/c1");
  for (const name of ["Jordan", "Ada"]) {
    const row = page.getByRole("article").filter({ hasText: name });
    await row.getByRole("button", { name: "Review" }).click();
    await expect(page.locator("pre")).toHaveText("<h1>" + name + "</h1>");
    await expect(page.getByRole("spinbutton")).toHaveCount(name === "Jordan" ? 0 : 1);
    await page.keyboard.press("Escape");
  }
});

test("legacy records remain reviewable but cannot be graded or ranked", async ({ page }) => {
  await fixtures(page, "light");
  const legacy = { ...rows[0], username: "Legacy", user: "legacy-id", status: undefined, evaluated: true };
  await page.route("**/api/submissions", route => route.fulfill({ json: { data: [legacy, rows[1]] } }));
  await page.goto("/monitor");
  const record = page.getByRole("article").filter({ hasText: "Legacy" });
  await expect(record).toContainText("Status unknown");
  await expect(record.getByRole("button", { name: /Grade|Edit score/ })).toHaveCount(0);
  await record.getByRole("button", { name: "Review" }).click();
  await expect(page.getByRole("dialog")).toContainText("Status unknown");
  await expect(page.getByRole("spinbutton")).toHaveCount(0);
  await page.goto("/leaderboard/Beginner");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Mira");
});

test("incomplete file reviews block grading and can be reopened", async ({ page }) => {
  await fixtures(page, "light");
  const sourceFiles = [{ filename: "index.html" }, { filename: "extra.js" }];
  const record = { ...rows[3], sourceFiles };
  await page.route("**/api/submissions", route => route.fulfill({ json: { data: [record] } }));
  let complete = false;
  await page.route("**/api/submissions/s3/files", route => route.fulfill({ json: {
    data: sourceFiles.slice(0, complete ? 2 : 1).map(file => ({ ...file, content: "" })),
  } }));
  await page.goto("/monitor");
  const grade = page.getByRole("button", { name: "Grade", exact: true });
  await grade.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Could not load all files");
  await expect(dialog.getByRole("spinbutton")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close" }).click();
  complete = true;
  await grade.click();
  await expect(dialog.getByRole("spinbutton")).toBeFocused();
  await expect(page.locator(":is(input, select, textarea):not([id]):not([name])")).toHaveCount(0);
  await expect(dialog.locator("pre")).toHaveText("Empty file");
});
