import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ headless: true });
const output = fileURLToPath(new URL("../../../docs/ui-redesign/phase3c1-screenshots/", import.meta.url));
await mkdir(output, { recursive: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const theme of ["dark", "light"]) {
    for (const width of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto("http://127.0.0.1:4175/__design-system", { waitUntil: "networkidle" });
      await page.getByLabel("Theme").selectOption(theme);
      await page.evaluate(() => document.fonts.ready);
      const measurements = await page.evaluate(() => ({
        viewport: window.innerWidth,
        content: document.documentElement.scrollWidth,
        theme: document.documentElement.dataset.theme,
        fonts: document.fonts.check('16px "Geist Sans"') && document.fonts.check('16px "JetBrains Mono Variable"'),
        badge: { width: getComputedStyle(document.querySelector(".ds-badge")).width, justify: getComputedStyle(document.querySelector(".ds-badge")).justifySelf },
      }));
      assert.equal(measurements.theme, theme);
      assert.ok(measurements.content <= measurements.viewport, `horizontal overflow at ${width}px (${theme})`);
      assert.equal(measurements.fonts, true);
      assert.notEqual(measurements.badge.justify, "stretch");
      assert.ok(parseFloat(measurements.badge.width) < 300, `badge unexpectedly spans ${measurements.badge.width}`);
      await page.screenshot({ path: `${output}/${theme}-${width}.png`, fullPage: true });
      if (width === 1440 && theme === "dark") {
        await page.getByText("Actions", { exact: true }).last().click();
        await page.keyboard.press("ArrowDown");
        assert.equal(await page.evaluate(() => document.activeElement.textContent), "Edit");
        await page.keyboard.press("ArrowDown");
        assert.equal(await page.evaluate(() => document.activeElement.textContent), "Archive");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Open dialog" }).click();
        assert.equal(await page.locator("dialog").first().evaluate((dialog) => dialog.open), true);
        await page.keyboard.press("Tab");
        assert.equal(await page.locator("dialog").first().evaluate((dialog) => dialog.contains(document.activeElement)), true, `dialog focus escaped to ${await page.evaluate(() => document.activeElement?.outerHTML)}`);
        await page.keyboard.press("Escape");
        assert.equal(await page.locator("dialog").first().evaluate((dialog) => dialog.open), false);
        assert.equal(await page.evaluate(() => document.activeElement.textContent), "Open dialog");
        await page.getByRole("button", { name: "Open drawer" }).click();
        await page.keyboard.press("Escape");
        assert.equal(await page.locator(".ds-drawer").evaluate((dialog) => dialog.open), false);
        await page.emulateMedia({ reducedMotion: "reduce" });
        assert.equal(await page.locator(".ds-spinner").nth(1).evaluate((element) => getComputedStyle(element).animationDuration), "1e-05s");
      }
      if (width === 1440 && theme === "light") {
        await page.getByLabel("Theme").selectOption("system");
        await page.emulateMedia({ colorScheme: "light" });
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");
        await page.emulateMedia({ colorScheme: "dark" });
        await page.waitForTimeout(50);
        assert.deepEqual(await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, preference: document.documentElement.dataset.themePreference, systemLight: matchMedia("(prefers-color-scheme: light)").matches })), { theme: "dark", preference: "system", systemLight: false });
        await page.reload({ waitUntil: "networkidle" });
        assert.equal(await page.evaluate(() => document.documentElement.dataset.themePreference), "system");
      }
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
