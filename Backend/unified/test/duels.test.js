import test from "node:test";
import assert from "node:assert/strict";
import { scoreTask, chooseTask, describeTask } from "../src/services/duels.js";
test("all built-in tasks have five attainable checks and ignore scripts and comments", () => {
  const solutions = {
    profile:
      '<h1>My profile</h1><article><p>Bio</p><img alt="me"></article><style>article{border-radius:10px}</style>',
    nav: "<h1>Studio</h1><nav>" + '<a href="/">home</a>'.repeat(3) + "</nav><style>nav{display:flex}</style>",
    contact: '<h1>Get in touch</h1><form><input type="email"><textarea></textarea><button>Go</button></form>',
    recipe:
      "<h1>My recipe</h1><h2>Ingredients</h2><ul><li>A<li>B<li>C</ul><h2>Steps</h2><ol><li>A<li>B</ol><style>ol{padding:1rem}</style>",
    login:
      '<h1>Sign in</h1><form><label><input type="email"></label><label><input type="password"></label><button type="submit">Go</button></form>',
    plans:
      "<h1>Plans</h1><main>" +
      "<article><button>Buy</button></article>".repeat(3) +
      "</main><style>main{display:grid;gap:1em}</style>",
    quiz:
      "<h1>Quick quiz</h1><fieldset><legend>Q</legend>" +
      '<label><input type="radio"></label>'.repeat(4) +
      '</fieldset><button type="submit">Go</button>',
    gallery: "<h1>Journeys</h1>" + '<figure><img alt="a"><figcaption>A</figcaption></figure>'.repeat(3),
    analytics:
      "<aside><nav></nav></aside><main><article></article><article></article><article></article></main><table><thead><tr><th>A<th>B<th>C</thead></table><style>main{display:grid}</style>",
    board:
      "<main>" +
      '<section><article draggable="true"></article><article draggable="true"></article></section>'.repeat(
        3,
      ) +
      "</main><style>main{grid-template-columns:1fr}</style>",
    cart:
      "<table><tbody>" +
      '<tr><td><input type="number"></td></tr>'.repeat(3) +
      "</tbody><tfoot><tr><td>Sum</td></tr></tfoot></table><form><button>Go</button></form>",
    weather:
      '<input type="search"><main>' +
      '<article><time datetime="2026-12-25"></time></article>'.repeat(5) +
      "</main><style>main{display:grid}</style>",
  };
  for (const [key, html] of Object.entries(solutions)) {
    assert.equal(describeTask(key).rules.length, 5);
    assert.deepEqual(
      scoreTask(key, html + "<style>@media(max-width:640px){main{margin:0}}</style>"),
      Array(5).fill(true),
      key,
    );
    assert.deepEqual(
      scoreTask(key, "<!--" + html + "--><script>" + html + "</script>"),
      Array(5).fill(false),
      key,
    );
  }
  for (const level of ["Beginner", "Intermediate", "Advanced"]) {
    const first = chooseTask(level);
    assert.notEqual(first, chooseTask(level, first));
  }
});
