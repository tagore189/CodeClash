# CodeClash Frontend Audit

This is the historical baseline. See [V2 release evidence](FINAL_RELEASE_READINESS_REPORT.md) for current routes, resolved defects, browser availability and measurements.

- **Initiative:** Frontend Redesign V2 - Hybrid Premium
- **Phase:** 3C.0 - Preparation and Technical Audit
- **Audit baseline:** `cc373290fd95cb6139fc1afaafa3702dc69fbf8f` (`feature/ui-redesign-v2`, aligned with the latest `origin/release/core-production` checkpoint when verified)
- **Audit scope:** `linking/CodeClash`; no application code, dependency manifests, or lockfiles were changed.

## Approval and environment

The user approved the completed local Phase 3B.4 15-VU verification for proceeding with this preparation. That run used commit `6d284f77b50748eea87c155053560e91a5ad1125`; the current UI audit uses the newer baseline above. Hosted Atlas/provider capacity remains unresolved and unproven. See [DEVELOPMENT_HANDOFF.md](../../DEVELOPMENT_HANDOFF.md) and [load-test/README.md](../../load-test/README.md). This audit did not connect to a backend, MongoDB, Atlas, Cloudinary, OAuth provider, or any production service.

Screenshots were captured from the local Vite development server using Microsoft Edge headless `159.0.4402.55`, with no authenticated account or production data. The API backend was not running; Vite logged `ECONNREFUSED` for `/api/auth/csrf` and `/api/config/features`. The feature gate therefore remained safely disabled; API-dependent behavior was not treated as verified. Screenshots are viewport captures, not full-page captures:

| Page | Desktop | Tablet | Mobile |
| --- | --- | --- | --- |
| Home | [1440 x 900](./baseline/home-desktop.png) | [768 x 1024](./baseline/home-768x1024.png) | [390 x 844](./baseline/home-390x844.png) |
| Login | [1440 x 900](./baseline/login-1440x900.png) | [768 x 1024](./baseline/login-768x1024.png) | [390 x 844](./baseline/login-390x844.png) |

These are visual baseline evidence only. They do not prove OAuth, API, authorization, Socket.IO, submission, or production-CSP behavior.

## Route-to-component inventory

Routes are declared in [`src/App.jsx`](../../linking/CodeClash/src/App.jsx). Page components are loaded through route-level lazy imports defined in [`src/layouts/lazyPages.js`](../../linking/CodeClash/src/layouts/lazyPages.js) and rendered inside shared layouts: `PublicLayout`, `AuthLayout`, `DashboardLayout`, and `WorkspaceLayout` ([`src/layouts/ApplicationLayouts.jsx`](../../linking/CodeClash/src/layouts/ApplicationLayouts.jsx)). A catch-all `*` route renders `NotFoundPage`. Existing URLs and route parameters are migration constraints; none are removed.

The baseline FRONTEND_AUDIT route table below contains **22 rows**, where aliased callback/leaderboard/monitor paths are grouped into single rows. The baseline `App.jsx` itself declared **25 raw application `Route` declarations** (plus the dev-only `/__design-system` showcase); the redesigned `App.jsx` preserves all 25 and adds one new `*` catch-all route (26 raw application declarations, plus showcase). No existing URL or route parameter is lost.

| Route | Layout owner | Component | User workflow |
| --- | --- | --- |
| `/` | PublicLayout | `Home` | Public landing page; enter participant or host flow. |
| `/login` | AuthLayout | `Login` | Email/password, Google or GitHub sign-in; post-auth redirect. |
| `/signup` | AuthLayout | `Signup` | Account registration and OAuth entry points. |
| `/auth/callback`, `/auth/google/callback` | AuthLayout | `GoogleCallback` | Complete Google OAuth callback and route by server-returned role. |
| `/auth/github/callback` | AuthLayout | `GitHubCallback` | Complete GitHub OAuth callback and route by server-returned role. |
| `/host` | DashboardLayout | `Host` | Host challenge creation, editing, deletion, image upload and deadline management. |
| `/prompt` | DashboardLayout | `PromptPage` | Browse challenges, select a difficulty and enter a challenge. |
| `/compiler/:challengeId` | WorkspaceLayout | `Compiler` | Load challenge, edit files, preview work, send drafts and submit. |
| `/leaderboard` | DashboardLayout | `Leaderboard` | Participant-facing leaderboard. |
| `/leaderboard/host`, `/leaderboard/:level` | DashboardLayout | `LeaderboardHost` | Host-facing leaderboard/review results. |
| `/monitor`, `/monitor/:challengeId` | WorkspaceLayout | `Monitor` | Host submission monitor, live participant updates, grading and code review. |
| `/contact` | PublicLayout | `ContactPage` | Contact form. |
| `/terms` | PublicLayout | `TermsAndConditions` | Terms content. |
| `/about` | PublicLayout | `AboutPage` | About content. |
| `/profile` | DashboardLayout | `ProfilePage` | Profile display and local/server-backed profile updates, including avatar behavior. |
| `/product-arena` | DashboardLayout | `ProductArenaLanding` | Gated Product Arena listing and entry point. |
| `/product-arena/host` | DashboardLayout | `ProductArenaHost` | Gated host challenge management. |
| `/product-arena/host/new` | DashboardLayout | `ProductChallengeForm` | Gated host challenge creation. |
| `/product-arena/host/:id/edit` | DashboardLayout | `ProductChallengeForm` | Gated host challenge editing. |
| `/product-arena/:id` | DashboardLayout | `ProductChallengeDetail` | Gated challenge detail. |
| `/product-arena/:id/submit` | DashboardLayout | `ProductSubmission` | Gated participant repository submission. |
| `/product-arena/host/:id/submissions` | DashboardLayout | `ProductArenaHostSubmissions` | Gated host submission review/evaluation. |
| `*` (new catch-all) | Application shell | `NotFoundPage` | Accessible unmatched-route page added in Phase 3C.2. |

`ChooseRole.jsx` exists but is not routed. The absence of a catch-all route is confirmed in `App.jsx`; unmatched-route UX should be specified during implementation, not silently mapped to an existing page.

## Workflows and integration boundaries to preserve

1. **Authentication and identity:** email/password plus Google and GitHub OAuth; callback handlers persist the existing browser state and redirect by the role returned by the server. Existing auth views use `loggedIn`, `userType`, `token`, email and profile keys in `localStorage`. These client values are presentation/navigation state, not authorization evidence. The Login "Reset Password" link currently only shows a local alert; it is not a backend password-reset workflow.
2. **API and CSRF:** `apiConfig.js` maps all legacy API aliases to same-origin `/api`, with Vite proxying to the local backend. `csrf.js` obtains `/api/auth/csrf` and supplies `X-CSRF-Token` on current mutation paths. Keep endpoint paths, payloads, credentials mode, and CSRF behavior unchanged. The production backend currently rejects cookie authentication; do not enable it as part of a redesign.
3. **Server authorization:** backend routes use authentication and role middleware; challenge ownership checks are separate from client-side role checks. Preserve server-returned roles and all existing 401/403 behavior. Never make a client-side route guard the security boundary.
4. **Challenges and deadlines:** hosts create/edit/delete challenges, upload optional images, set deadlines, and can reassign deadlines. Participants browse and choose a challenge level. The compiler checks the challenge end time, while the backend remains authoritative for deadline and mutation enforcement. Preserve all countdowns and deadline responses.
5. **Editor, preview and submission:** `Compiler` is a textarea-based multi-file editor (not Monaco). It emits `code-update` after a one-second debounce and `preview-update` after a two-second debounce; it joins the challenge room on connect and handles session invalidation. It restricts external paste/drop/context-menu actions, submits through the existing submission endpoint with a CSRF token, and prevents a second submission in its current UI state.
6. **Host monitoring and grading:** `Monitor` loads submissions, refreshes them periodically, joins a challenge room, receives participant code/preview updates, supports code review, grading, and navigation to the host leaderboard. Preserve challenge/user association, draft versus submitted state, grading persistence, and leaderboard consistency.
7. **Executable preview boundary:** keep the existing separate-origin runner, sandbox flags, source/origin/channel/schema checks, byte bound, and message protocol unchanged. The runner is not a decorative iframe; it is required by the challenge workflow. See [`ExecutablePreview.jsx`](../../linking/CodeClash/src/components/ExecutablePreview.jsx), [`HTTP_SECURITY.md`](../../Backend/unified/HTTP_SECURITY.md), and [`contentSecurityPolicy.js`](../../Backend/unified/src/middleware/contentSecurityPolicy.js).
8. **Images:** host challenge images and profile avatars are user-facing data. Preserve their upload routes, returned URLs, display/fallback behavior, and configured Cloudinary delivery. Do not silently replace uploads with local-only storage.
9. **Product Arena:** all seven routes are behind resolved runtime feature configuration, and the API client also blocks requests when disabled. Failed/unresolved configuration defaults to disabled. Keep it disabled; no UI redesign work may enable it. If separately approved later, preserve its host authoring/AI draft and improvement review, participant GitHub repository submission, and host evaluation/review/finalization workflows.
10. **Public content and profile:** preserve navigation and route behavior for About, Contact, Terms, and Profile; do not change contact submission or image/profile contracts as a side effect of shared-shell work.

## Baseline validation and performance

| Check | Result | Scope/limitation |
| --- | --- | --- |
| Frontend lint (`npm run lint`) | Pass | Existing source only. |
| Frontend unit tests (`node --test`) | 27 passed, 1 failed, 28 total | Failure is the existing deep-equality expectation in `test/productArenaFeatureConfig.test.js`: it omits `executablePreviewOrigin: null`, which the current feature state returns. This is a stale test expectation, not a feature enablement. |
| Production Vite build | Pass | Built to a unique temporary output directory; the pre-existing `dist` was not overwritten. |
| Browser/E2E workflow suite | Not run | The installed frontend tree did not provide the Playwright runner; the existing E2E flows also require a synthetic backend/session. Do not interpret screenshots as workflow tests. |
| Accessibility audit / color contrast measurement | Not run | Findings below are source/visual observations; no axe or contrast score is claimed. |
| Runtime performance trace / Lighthouse | Not run | Bundle output is the measured baseline; runtime latency/CPU is not measured by this UI audit. |

Production build output: **459,268 B JavaScript** (143.51 kB gzip), **58,163 B CSS** (11.41 kB gzip), and **1,999,312 B total emitted output**. The imported fallback image `src/assets/i.png` is **871,903 B**. These are build artifacts, not transfer measurements from a production CDN. All route components are statically imported by `App.jsx`; no route chunking is configured. The source currently uses a textarea editor.

The package manifest has React 19.1.0, Vite 7.3.8, React Router 7.18.7, Axios 1.22.0, Socket.IO client 4.8.4, and `lucide-react` 0.525.0; `react-feather` is also present. Tailwind CSS, shadcn/ui primitives and Monaco Editor are not installed. No dependency was installed or changed during this audit.

## Confirmed findings versus follow-up opportunities

| Finding | Evidence | Classification / response |
| --- | --- | --- |
| Home and login overflow at 390 px | The mobile screenshots show header navigation/content and the login card clipped horizontally; Playwright confirmed `.auth-box` (`width: 350px` + `padding: 30px` = 410px) overflows a 390px viewport on `/login` and `/signup`. | **Pre-existing, not a Phase 3C.2 regression:** `src/styles/loginsignup.css` is unchanged from baseline (`git diff bf38a7cf` shows no change). Present in baseline too. Fix responsively without changing route or form behavior in follow-up work. |
| CSS import filename case mismatch | `Compiler.jsx` imports `../styles/compiler.css`, while the tracked file is `styles/Compiler.css`. | Confirmed portability hazard: Windows resolves this case-insensitively; case-sensitive build environments may fail. Correct the import casing and validate on the supported CI/deploy platform in a later implementation phase. |
| Favicon reference is invalid | `index.html` points to `/vite.svg`, which is not present in the tracked frontend assets; its `type` attribute is also not a MIME type. `public/logo.jpg` is emitted in the build. | Confirmed asset/reference defect. Fix deliberately with the intended brand icon. |
| Page styles reset global elements | `Home.css`, `Host.css`, `Monitor.css`, `AboutUs.css`, `Leaderboard.css`, and other page styles target `*`, `body`, `html`, or `#root`; some set global background/font/overflow values. | Confirmed CSS collision risk. Move shared reset/tokens to one owned entry point and scope page styles incrementally. |
| Clickable elements are not consistently semantic | Header navigation uses clickable `span`/`div`; login/password toggle and sign-up use non-button elements; Compiler file tabs use clickable spans; Monitor grade/view icons use click handlers on icons. Login inputs have placeholders but no associated labels. | Confirmed keyboard/screen-reader usability issues. Replace with links/buttons and labelled controls while preserving their actions. |
| Motion preference is not implemented | No `prefers-reduced-motion` rule was found in the frontend styles. | Confirmed accessibility gap. Add reduced-motion treatment and avoid making animation the only status signal. |
| Password reset is a placeholder | Login's reset link displays a local "Password reset link sent!" alert and does not call an API. | Confirmed workflow limitation, not a working password-reset feature. Do not imply otherwise in the redesign; implement a real flow only as separately scoped work. |
| Color contrast is unmeasured | No automated contrast tooling or numeric contrast audit was run. | Unknown, not a confirmed contrast failure. Establish measurable WCAG contrast acceptance before token sign-off. |
| No route-level code splitting | All routed page components are static imports in `App.jsx`. | **Addressed in Phase 3C.2:** route components now load through `lazyPages.js` (`React.lazy`) and are rendered inside `Suspense` boundaries with `RouteLoading`/`RouteFailure` fallbacks; a `*` catch-all `NotFoundPage` was added. Initial entry chunk is now the shared router/shell only; route components are separate lazy chunks. |
| Large fallback image and mixed typography | `src/assets/i.png` is 871,903 B and is imported by the shared header. Styles import several Google Fonts and use mixed Anta/Inter/Quicksand/Orbitron/Arial/monospace fallbacks. | Confirmed asset/typography baseline; optimize only with visual and image-delivery checks. |
| Security documentation has stale statements | Early paragraphs in `DEPLOYMENT.md` and `HTTP_SECURITY.md` say production CSP is not implemented; later dated updates and current middleware describe enforced production CSP. | Confirmed documentation drift. Reconcile text; actual hosted preview origin, final response headers and provider configuration still require authorized verification. |
| No explicit unmatched-route UI | `App.jsx` has no wildcard route. | Confirmed route inventory fact; propose an accessible not-found page while preserving current paths. |

## Phase 3C.2 implementation results

Shared shell, route layouts, lazy loading, and centralized auth display state implemented on `feature/ui-redesign-v2`. Verification performed against a synthetic local backend (MongoDB on disposable port 27018; **never port 27017**) with Vite dev server and Playwright.

| Check | Result |
| --- | --- |
| Route compatibility | All 25 baseline application routes preserved; all OAuth callback aliases (`/auth/callback`, `/auth/google/callback`, `/auth/github/callback`), both monitor routes (`/monitor`, `/monitor/:challengeId`), all three leaderboard routes, and all seven Product Arena routes unchanged. New `*` catch-all `NotFoundPage` added. No URL or parameter lost. |
| ESLint (`npm run lint`) | Pass, 0 errors |
| Frontend unit tests (`node --test`) | 33 passed, 0 failed |
| Production Vite build | Pass; initial entry `index-*.js` 318,681 B; all JS chunks 478,822 B; CSS 76,761 B; total emitted 1,276,609 B |
| npm audit (full and production-only) | 0 vulnerabilities |
| Preview-isolation browser test | Pass; all CSP/sandbox attack vectors blocked |
| Playwright auth workflow (`e2e/phase3b4.spec.js`) | Pass; legacy bearer mode: login → challenge → Socket.IO realtime → submission → grade → leaderboard → logout → session revocation |
| Responsive (390/768/1024/1440px) | No horizontal overflow on `/`, `/login`, `/about`, `/contact`, `/terms` at all four viewports except pre-existing `.auth-box` overflow at 390px on `/login`/`/signup` (unchanged from baseline). Light/dark theme toggle passes. Mobile drawer opens; keyboard focus management present. |
| Product Arena | Remains disabled; `PRODUCT_ARENA_ENABLED=false`; routes/API gated unchanged |

## Phase 3C.3 implementation results

Public and authentication pages redesigned on `feature/ui-redesign-v2`, preserving all Phase 3C.2 implementation. Hybrid Premium design: dark-first neutral backgrounds, indigo primary accents, Geist interface typography, JetBrains Mono for code, refined borders, subtle shadows, minimal motion.

| Page | Changes |
| --- | --- |
| `/` (Home) | Completely redesigned: hero with "Code. Compete. Create." heading, Explore Challenges and Host a Contest actions, original SVG product workspace illustration, core capabilities, how-it-works steps, participant/host benefits. Uses `PublicLayout` (no duplicated header/footer). Removed floating-code/binary/symbol animations. |
| `/login` | Redesigned using `AuthLayout` and shared form components (`Input`, `Label`, `Button`, `Alert`). Email/password fields with accessible labels, password visibility toggle, Google and GitHub OAuth, registration link, inline validation, loading/disabled states. All auth handlers, CSRF, redirects, role behavior, and API contracts preserved. |
| `/signup` | Redesigned using `AuthLayout` and shared form components. Email/password fields, password strength feedback, server-side validation, Google OAuth, registration success handling. All existing fields/requirements preserved; no unsupported fields added. |
| `/auth/google/callback`, `/auth/github/callback` | Standardized loading/success/failure presentation using `Spinner`, `Alert`, `Button`. All callback URLs, OAuth exchanges, authentication logic, and redirect behavior preserved. |
| `/about` | Redesigned using `PublicLayout` with prose typography, section cards, and go-to-top link. All legal content preserved. |
| `/contact` | Redesigned using `PublicLayout` with shared form components. All fields and `sendContact` API behavior preserved. |
| `/terms` | Redesigned using `PublicLayout` with prose typography. All legal content preserved; no invented contact details. |
| `*` catch-all | `NotFoundPage` in `ApplicationLayouts.jsx` (Phase 3C.2) unchanged. |

Verification:

| Check | Result |
| --- | --- |
| ESLint (`npm run lint`) | Pass, 0 errors |
| Frontend unit tests (`node --test`) | 33 passed, 0 failed |
| Production Vite build | Pass; initial entry `index-*.js` 319,137 B; all JS chunks 484,143 B; CSS 73,541 B; total emitted 1,278,710 B |
| npm audit (full and production-only) | 0 vulnerabilities |
| Responsive (390/768/1024/1440px) | 30/30 Playwright checks pass: no horizontal overflow on `/`, `/login`, `/signup`, `/about`, `/contact`, `/terms`; `overflow-x: hidden` on `html`; dark/light theme toggle; accessible form labels; password visibility toggle; keyboard navigation; skip-to-content link; mobile drawer open/close. |
| Theme | Dark and light themes verified; Geist + JetBrains Mono typography; indigo primary accents; design-system tokens reused. |
| CSS cleanup | Removed superseded `loginsignup.css`, `AboutUs.css`, `ContactUs.css` (confirmed no remaining imports). No legacy styles for participant/compiler/host/monitoring removed. |
| Product Arena | Remains disabled; `PRODUCT_ARENA_ENABLED=false`; routes/API gated unchanged. |

Deferred backend integration tests:

- Playwright `e2e/phase3b4.spec.js` (auth workflow: login → challenge → Socket.IO → submission → grade → leaderboard → logout → revocation) — **DEFERRED**: requires a seeded backend with MongoDB; local MongoDB connectivity unresolved in this phase. Not reported as passed.
- Real OAuth exchange with Google/GitHub providers — **DEFERRED**: requires provider credentials and backend.
- Production CSP browser run — **DEFERRED**: requires hosted deployment.

## Audit limits

Only Home and Login were captured across three viewport sizes. API-backed authenticated screens were not populated with fixtures, and no real OAuth exchange, backend interaction, screen-reader run, keyboard-only run, contrast measurement, production CSP browser run, or hosted request was performed. The prior 15-VU run remains approved as a local result only; the hosted capacity blocker is separate and unresolved.
