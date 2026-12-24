import { randomInt } from "node:crypto";
import { parse } from "parse5";
import postcss from "postcss";

// Declarative, versioned tasks. No user scripts, stylesheets or remote resources run here.
const tag = (name, count = 1, parent) => [
  "Include " + count + " <" + name + ">" + (parent ? " inside <" + parent + ">" : ""),
  ({ nodes }) => nodes.filter((n) => n.tagName === name && (!parent || inside(n, parent))).length >= count,
];
function inside(n, parent) {
  for (let p = n.parentNode; p; p = p.parentNode) if (p.tagName === parent) return true;
  return false;
}
const attr = (name, key, value, count = 1) => [
  "Include " + count + " <" + name + "> with " + key + (value ? '="' + value + '"' : " set"),
  ({ nodes }) =>
    nodes.filter(
      (n) =>
        n.tagName === name &&
        n.attrs.some((a) => a.name === key && (value ? a.value === value : a.value.trim())),
    ).length >= count,
];
const title = (text) => [
  "Give an <h1> the text “" + text + "”",
  ({ nodes }) =>
    nodes.some(
      (n) =>
        n.tagName === "h1" &&
        n.childNodes
          .map((c) => c.value || "")
          .join("")
          .trim() === text,
    ),
];
const css = (key, value) => [
  "In a <style> rule, set " + key + (value ? " to " + value : ""),
  ({ rules }) => rules.some((r) => r.prop === key && r.value.trim() && (!value || r.value.trim() === value)),
];
const responsive = ["Include a width-based @media block with a CSS declaration", ({ media }) => media];
const grid = css("display", "grid"),
  flex = css("display", "flex");
const bank = [
  [
    "profile",
    "Beginner",
    "Designer profile",
    title("My profile"),
    tag("article"),
    attr("img", "alt"),
    tag("p", 1, "article"),
    css("border-radius"),
  ],
  [
    "nav",
    "Beginner",
    "Studio navigation",
    title("Studio"),
    tag("nav"),
    tag("a", 3, "nav"),
    attr("a", "href", null, 3),
    flex,
  ],
  [
    "contact",
    "Beginner",
    "Contact form",
    title("Get in touch"),
    tag("form"),
    attr("input", "type", "email"),
    tag("textarea", 1, "form"),
    tag("button", 1, "form"),
  ],
  [
    "recipe",
    "Beginner",
    "Recipe card",
    title("My recipe"),
    tag("h2", 2),
    tag("li", 3, "ul"),
    tag("li", 2, "ol"),
    css("padding"),
  ],
  [
    "login",
    "Intermediate",
    "Member login",
    title("Sign in"),
    attr("input", "type", "email"),
    attr("input", "type", "password"),
    tag("label", 2, "form"),
    attr("button", "type", "submit"),
  ],
  [
    "plans",
    "Intermediate",
    "Pricing comparison",
    title("Plans"),
    tag("article", 3, "main"),
    tag("button", 3, "article"),
    grid,
    css("gap"),
  ],
  [
    "quiz",
    "Intermediate",
    "Quiz layout",
    title("Quick quiz"),
    tag("legend", 1, "fieldset"),
    attr("input", "type", "radio", 4),
    tag("label", 4, "fieldset"),
    attr("button", "type", "submit"),
  ],
  [
    "gallery",
    "Intermediate",
    "Travel gallery",
    title("Journeys"),
    tag("figure", 3),
    tag("figcaption", 3, "figure"),
    attr("img", "alt", null, 3),
    responsive,
  ],
  [
    "analytics",
    "Advanced",
    "Analytics dashboard",
    tag("nav", 1, "aside"),
    tag("article", 3, "main"),
    tag("th", 3, "thead"),
    grid,
    responsive,
  ],
  [
    "board",
    "Advanced",
    "Kanban workspace",
    tag("section", 3, "main"),
    tag("article", 6, "section"),
    attr("article", "draggable", "true", 6),
    css("grid-template-columns"),
    responsive,
  ],
  [
    "cart",
    "Advanced",
    "Shopping cart",
    tag("tr", 3, "tbody"),
    attr("input", "type", "number", 3),
    tag("td", 1, "tfoot"),
    tag("button", 1, "form"),
    responsive,
  ],
  [
    "weather",
    "Advanced",
    "Weather forecast",
    attr("input", "type", "search"),
    tag("article", 5, "main"),
    attr("time", "datetime", null, 5),
    grid,
    responsive,
  ],
];
export function chooseTask(difficulty, previous) {
  const options = bank.filter(([key, level]) => level === difficulty && key !== previous);
  return options[randomInt(options.length)][0];
}
export function describeTask(key) {
  const [, , title, ...rules] = bank.find((row) => row[0] === key);
  return { title, rules: rules.map(([label]) => label) };
}
export function scoreTask(key, source) {
  const [, , , ...tests] = bank.find((row) => row[0] === key);
  const nodes = [],
    rules = [];
  let media = false;
  const stack = [parse(source)];
  while (stack.length) {
    const n = stack.pop();
    if (n.tagName === "style") {
      try {
        const tree = postcss.parse(n.childNodes.map((c) => c.value).join(""));
        tree.walkDecls((d) => {
          if (d.parent.type !== "rule" || !d.value.trim()) return;
          rules.push(d);
          if (d.parent.parent?.name === "media" && /width/i.test(d.parent.parent.params)) media = true;
        });
      } catch {
        /* Invalid styles do not earn CSS points. */
      }
    }
    if (
      ["script", "template", "style", "noscript"].includes(n.tagName) ||
      n.attrs?.some((a) => a.name === "hidden")
    )
      continue;
    if (n.tagName) nodes.push(n);
    for (const child of n.childNodes || []) stack.push(child);
  }
  return tests.map(([, check]) => check({ nodes, rules, media }));
}
export function result(room) {
  const checks = room.players.map(
    (p) => room.entries.find((e) => String(e.player) === String(p))?.checks || [],
  );
  return { checks, scores: checks.map((list) => list.filter(Boolean).length * 20) };
}
