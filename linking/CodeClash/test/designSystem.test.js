import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const css = await readFile(new URL("../src/styles/design-system.css", import.meta.url), "utf8");
const hex = (value) => value.match(/[a-f\d]{2}/gi).map((part) => parseInt(part, 16) / 255).map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
const luminance = (value) => {
  const [red, green, blue] = hex(value);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const contrast = (foreground, background) => {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
};

test("design system defines complete light and dark token sets with accessible text pairs", () => {
  for (const theme of ["dark", "light"]) {
    assert.match(css, new RegExp(`data-theme=\\"${theme}\\"`));
    for (const token of ["canvas", "surface", "surface-raised", "border", "control-border", "text", "text-muted", "primary", "success", "warning", "error", "info"]) {
      assert.match(css, new RegExp(`--color-${token}:`));
    }
  }
  for (const token of [
    "--color-canvas: #09090b", "--color-surface: #18181b", "--color-surface-raised: #27272a", "--color-border: #3f3f46",
    "--color-text: #fafafa", "--color-text-muted: #a1a1aa", "--color-primary: #6366f1", "--color-primary-action: #818cf8",
    "--color-canvas: #fafafa", "--color-surface: #fff", "--color-text: #18181b", "--color-text-muted: #52525b", "--color-primary: #4f46e5",
    "--color-success: #10b981", "--color-warning: #f59e0b", "--color-error: #ef4444", "--color-info: #3b82f6",
  ]) assert.ok(css.includes(token), `missing token ${token}`);
  const pairs = [
    ["#fafafa", "#09090b"], ["#a1a1aa", "#18181b"], ["#09090b", "#818cf8"],
    ["#18181b", "#fafafa"], ["#52525b", "#fafafa"], ["#ffffff", "#4f46e5"],
    ["#052e24", "#10b981"], ["#271800", "#f59e0b"], ["#09090b", "#ef4444"],
    ["#09090b", "#3b82f6"], ["#ffffff", "#b91c1c"], ["#ffffff", "#92400e"],
    ["#ffffff", "#047857"], ["#ffffff", "#1d4ed8"],
  ];
  for (const [foreground, background] of pairs) assert.ok(contrast(foreground, background) >= 4.5, `${foreground} on ${background} fails 4.5:1`);
  for (const [foreground, background] of [["#71717a", "#18181b"], ["#71717a", "#27272a"], ["#71717a", "#ffffff"], ["#71717a", "#f4f4f5"], ["#a5b4fc", "#18181b"], ["#4338ca", "#ffffff"]]) {
    assert.ok(contrast(foreground, background) >= 3, `${foreground} on ${background} fails 3:1`);
  }
});

test("theme storage is isolated from auth and every primitive has a semantic implementation", async () => {
  const bootstrap = await readFile(new URL("../public/theme-bootstrap.js", import.meta.url), "utf8");
  assert.match(bootstrap, /codeclash-theme/);
  assert.doesNotMatch(bootstrap, /token|loggedIn|userType|auth/i);
  const components = await readFile(new URL("../src/components/ui/components.jsx", import.meta.url), "utf8");
  for (const name of ["Button", "IconButton", "Input", "Textarea", "Select", "Checkbox", "Label", "Card", "Badge", "Avatar", "Separator", "Tooltip", "Alert", "Spinner", "Skeleton", "EmptyState", "ErrorState", "Dialog", "Drawer", "DropdownMenu", "ThemePicker"]) {
    assert.match(components, new RegExp(`export function ${name}\\b`));
  }
});
