import { test, expect } from "@playwright/test";

const MOCK_CHALLENGE = {
  _id: "mock-compiler-1",
  title: "Build a Landing Page",
  description:
    "Create a responsive landing page using HTML and CSS. Include a navigation bar, a hero section with a call-to-action, and a footer. Ensure the layout works on mobile and desktop.",
  difficulty: "Intermediate",
  end: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  sampleImage: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='400'%3E%3Crect width='100%25' height='100%25' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2364748b' font-size='24'%3EReference Image%3C/text%3E%3C/svg%3E",
  files: [
    { filename: "index.html", content: "<!DOCTYPE html>\n<html>\n<head>\n    <title>Challenge</title>\n</head>\n<body>\n    <h1>Your Solution</h1>\n</body>\n</html>" },
    { filename: "styles.css", content: "/* Your CSS styles here */\nbody {\n    font-family: Arial, sans-serif;\n    margin: 0;\n    padding: 20px;\n}" },
    { filename: "script.js", content: "// Your JavaScript code here\nconsole.log('Challenge started');" },
  ],
};

const viewports = [
  { name: "narrow-320", width: 320, height: 740 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "laptop-1024", width: 1024, height: 768 },
  { name: "desktop-1440", width: 1440, height: 900 },
];

const themes = ["dark", "light"];

const runner = "http://127.0.0.1:4174";
const screenshots = "../../docs/ui-redesign/phase3c5-screenshots";
const editor = (page) => page.getByRole("textbox");
const button = (page, name) => page.getByRole("button", { name, exact: true });
const output = (page) => page.frameLocator('iframe[title="Live preview"]').frameLocator("iframe");

async function checkPreviewSize(page) {
  const frame = page.locator('iframe[title="Live preview"]');
  const outer = await frame.boundingBox();
  const inner = await output(page).locator("html").evaluate(() => [window.innerWidth, window.innerHeight]);
  expect(Math.abs(inner[0] - outer.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(inner[1] - outer.height)).toBeLessThanOrEqual(1);
  const header = await page.locator(".cc-panel-header:visible").last().boundingBox();
  const reset = await button(page, "Reset preview").boundingBox();
  expect(Math.abs(outer.y - header.y - header.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(reset.y - outer.y - outer.height)).toBeLessThanOrEqual(9);
}

async function workspace(page, { theme = "dark", challenge = MOCK_CHALLENGE, realtime = false } = {}) {
  await page.route(runner + "/**", (route) => {
    const script = route.request().url().endsWith("runner.js");
    return route.fulfill({
      path: "../../preview-runner/" + (script ? "runner.js" : "index.html"),
      contentType: script ? "text/javascript" : "text/html",
    });
  });
  await page.route("http://127.0.0.1:5173/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const responses = {
      "/api/config/features": { data: { authenticationMode: realtime ? "legacy-bearer" : null, executablePreviewOrigin: runner } },
      "/api/auth/csrf": { csrfToken: "test-csrf" },
      "/api/auth/me": { user: { id: "p1", role: "participant", username: "Ada" } },
      ["/api/submissions/draft/" + challenge?._id]: { data: null },
      "/api/challenges": { data: challenge ? [challenge] : [] },
    };
    return route.fulfill({ json: responses[path] || { data: [] } });
  });
  await page.addInitScript((theme) => {
    if (window !== window.top) return;
    Object.assign(localStorage, { loggedIn: "true", token: "test-token", username: "Ada", userId: "p1",
      email: "ada@example.test", "level_mock-compiler-1": "Advanced", "codeclash-theme": theme });
  }, theme);
  await page.goto("/compiler/mock-compiler-1");
}

async function checkBounds(page) {
  expect(await page.evaluate(() => {
    const offenders = [];
    for (const node of document.querySelectorAll(".cc-workspace-shell, .cc-workspace-shell *")) {
      if (node.closest(".cc-tabs-wrap, .cc-skip-link, dialog:not([open]), details:not([open]) .ds-menu-items")) continue;
      const rect = node.getBoundingClientRect();
      if (!rect.width) continue;
      if (rect.left < -1 || rect.right > innerWidth + 1 ||
          (node.clientWidth && node.scrollWidth > node.clientWidth + 1 && node.tagName !== "TEXTAREA")) {
        offenders.push([node.className, rect.left, rect.right, node.scrollWidth, node.clientWidth]);
      }
    }
    if (document.documentElement.scrollHeight > innerHeight + 1) offenders.push("page scroll");
    return offenders;
  })).toEqual([]);
}

for (const viewport of viewports) {
  for (const theme of themes) {
    test(`compiler workspace renders ${viewport.name} ${theme} theme`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await workspace(page, { theme });
      await expect(page.getByRole("heading", { name: MOCK_CHALLENGE.title })).toBeVisible();
      await expect(page.getByText("Intermediate")).toBeVisible();
      await expect(page.getByLabel("Workspace status")).toHaveCount(0);
      await expect(button(page, "Submit code")).toBeEnabled();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(editor(page)).toBeVisible();
      await expect(output(page).locator("h1")).toHaveText("Your Solution");
      await page.evaluate(() => document.fonts.ready);
      await checkBounds(page);
      await page.screenshot({ path: `${screenshots}/compiler-${viewport.name}-${theme}.png` });
      if (viewport.width === 1440 || viewport.width === 390) {
        await page.screenshot({ path: `../../docs/ui-redesign/final-screenshots/compiler-${viewport.width}-${theme}.png` });
      }
      if (viewport.width < 1024) {
        await button(page, "Toggle files").click();
        await expect(button(page, "index.html")).toBeVisible();
        await checkBounds(page);
        await button(page, "Toggle files").click();
      }
      if (viewport.width <= 390) {
        await button(page, "Preview").click();
        await expect(editor(page)).toBeHidden();
        await checkBounds(page);
        if (viewport.width === 390) await page.screenshot({ path: `${screenshots}/preview-${theme}.png` });
      }
      await expect(button(page, "Fullscreen preview")).toBeVisible();
      await expect(button(page, "Reset preview")).toBeVisible();
      await checkPreviewSize(page);
    });
  }
}

test("system theme, reduced motion, instructions, reference and fullscreen focus", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await workspace(page, { theme: "system" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await button(page, "Instructions").press("Enter");
  await expect(page.getByText(MOCK_CHALLENGE.description)).toBeVisible();
  await button(page, "Instructions").press("Space");
  for (const label of ["View reference image", "Fullscreen preview"]) {
    const trigger = button(page, label);
    await trigger.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    if (label.startsWith("Full")) {
      await expect(output(page).locator("h1")).toHaveText("Your Solution");
      await checkPreviewSize(page);
      await expect(page.locator("iframe")).toHaveCount(1);
      await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
    } else {
      await expect(page.getByRole("dialog").locator("img")).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
  expect(await button(page, "Submit code").evaluate(el => parseFloat(getComputedStyle(el).transitionDuration))).toBeLessThan(0.001);
});

test("default templates, file operations, tab keys and clipboard policy", async ({ page }) => {
  await workspace(page, { challenge: { ...MOCK_CHALLENGE, files: [] } });
  await expect(editor(page)).toHaveValue(/Your Solution/);
  await page.getByRole("tab", { name: "index.html" }).press("ArrowRight");
  await expect(editor(page)).toHaveValue(/Your CSS styles/);
  await button(page, "index.html").click();
  await expect(button(page, "Delete index.html")).toHaveCount(0);
  for (const name of ["extra.js", "extra_1.js"]) {
    page.once("dialog", d => d.accept("extra.js"));
    await button(page, "Add file").click();
    await expect(editor(page)).toHaveAccessibleName("Edit " + name);
    await editor(page).fill("");
  }
  page.once("dialog", d => d.accept());
  await button(page, "Delete extra_1.js").click();
  await expect(page.getByRole("tab", { name: "extra_1.js" })).toHaveCount(0);
  const policy = await editor(page).evaluate(el => {
    const paste = text => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      return el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
    };
    el.setSelectionRange(0, 4);
    el.dispatchEvent(new ClipboardEvent("copy", { bubbles: true }));
    return [paste("external"), paste(el.value.slice(0,4)), ...["drop","contextmenu"].map(type =>
      el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true })))];
  });
  expect(policy).toEqual([false, true, false, false]);
  await expect(page.getByRole("alert")).toContainText("External paste");
});

test("confirmation, error retry, single pending POST, success and redirect", async ({ page }) => {
  await workspace(page);
  const requests = [];
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  await page.route("**/api/submissions", async route => {
    requests.push(route.request());
    if (requests.length === 1) return route.fulfill({ status: 429, json: {} });
    await pending;
    await route.fulfill({ json: { success: true } });
  });
  const trigger = button(page, "Submit code").first();
  await trigger.click();
  await button(page, "Cancel").click();
  await expect(trigger).toBeFocused();
  expect(requests).toHaveLength(0);
  await trigger.click();
  const accept = button(page.getByRole("dialog"), "Submit code");
  await accept.click();
  await expect(page.getByRole("alert")).toContainText("Too many requests");
  await accept.evaluate(el => { el.click(); el.click(); });
  await expect(button(page.getByRole("dialog"), "Submitting...")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].headers()["x-csrf-token"]).toBe("test-csrf");
  expect(requests[1].postDataJSON()).toEqual({
    userId: null, hiddenCount: 0, username: "Ada", email: "ada@example.test", contestId: MOCK_CHALLENGE._id,
    sourceFiles: MOCK_CHALLENGE.files, level: "Advanced", startedAt: expect.any(String),
  });
  finish();
  await expect(page.getByText("Code submitted successfully!")).toBeVisible();
  await expect(page).toHaveURL(/\/leaderboard$/);
  expect(requests).toHaveLength(2);
});

test("missing and expired challenges cannot start", async ({ page }) => {
  await workspace(page, { challenge: null });
  await expect(page.getByRole("alert")).toContainText("could not be found");
  await workspace(page, { challenge: { ...MOCK_CHALLENGE, end: "2020-01-01" } });
  await expect(page).toHaveURL(/\/prompt$/);
});

test("submission confirmation includes additional source files", async ({ page }) => {
  await workspace(page);
  page.once("dialog", dialog => dialog.accept("extra.js"));
  await button(page, "Add file").click();
  await expect(editor(page)).toHaveAccessibleName("Edit extra.js");
  await editor(page).fill("console.log('additional file');");
  await button(page, "Submit code").click();
  const confirmation = page.getByRole("dialog");
  await expect(confirmation).toContainText("Included files (4) — index.html, styles.css, script.js, extra.js");
  await button(confirmation, "Cancel").click();
  await expect(editor(page)).toHaveValue("console.log('additional file');");
});

test("compiler keyboard copy, cut, paste and undo work across files", async ({ page }) => {
  await workspace(page);
  const input = editor(page);
  await input.fill("first\nsecond");
  await input.press("Control+a");
  await input.press("Control+c");
  await page.getByRole("tab", { name: "styles.css" }).click();
  await input.press("Control+a");
  await input.press("Control+v");
  await expect(input).toHaveValue("first\nsecond");
  await input.press("Control+a");
  await input.press("Control+x");
  await expect(input).toHaveValue("");
  await input.press("Control+v");
  await expect(input).toHaveValue("first\nsecond");
  await input.press("Control+z");
  await expect(input).toHaveValue("");
  await input.press("Control+Shift+z");
  await expect(input).toHaveValue("first\nsecond");
  await input.press("Tab");
  await expect(input).toHaveValue("first\nsecond  ");
});
