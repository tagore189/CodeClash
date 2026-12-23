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
  for (const theme of ["light", "dark"]) {
    const block = css.split(`:root[data-theme="${theme}"] {`)[1].split("}")[0];
    const values = Object.fromEntries([...block.matchAll(/--color-([a-z-]+): (#[a-f0-9]+);/g)]
      .map(([, key, value]) => [key, value === "#fff" ? "#ffffff" : value]));
    function check(a, b, minimum = 4.5) {
      assert.ok(contrast(values[a], values[b]) >= minimum, `${theme} ${a} on ${b} fails ${minimum}:1`);
    }
    for (const surface of ["canvas", "surface", "surface-raised"]) {
      for (const text of ["text", "text-muted", "primary-action", "accent", "violet"]) check(text, surface);
      for (const control of ["control-border", "focus"]) check(control, surface, 3);
    }
    for (const key of ["primary", "success", "warning", "error", "info"]) check("on-" + key, key);
    check("on-primary", "primary-action");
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
