# CodeClash Frontend Audit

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

Routes are declared in [`src/App.jsx`](../../linking/CodeClash/src/App.jsx). Components are statically imported; there is no route-level lazy loading or catch-all route. Existing URLs and route parameters are migration constraints.

| Route | Component | User workflow |
| --- | --- | --- |
| `/` | `Home` | Public landing page; enter participant or host flow. |
| `/login` | `Login` | Email/password, Google or GitHub sign-in; post-auth redirect. |
| `/signup` | `Signup` | Account registration and OAuth entry points. |
| `/auth/callback`, `/auth/google/callback` | `GoogleCallback` | Complete Google OAuth callback and route by server-returned role. |
| `/auth/github/callback` | `GitHubCallback` | Complete GitHub OAuth callback and route by server-returned role. |
| `/host` | `Host` | Host challenge creation, editing, deletion, image upload and deadline management. |
| `/prompt` | `PromptPage` | Browse challenges, select a difficulty and enter a challenge. |
| `/compiler/:challengeId` | `Compiler` | Load challenge, edit files, preview work, send drafts and submit. |
| `/leaderboard` | `Leaderboard` | Participant-facing leaderboard. |
| `/leaderboard/host`, `/leaderboard/:level` | `LeaderboardHost` | Host-facing leaderboard/review results. |
| `/monitor`, `/monitor/:challengeId` | `Monitor` | Host submission monitor, live participant updates, grading and code review. |
| `/contact` | `ContactPage` | Contact form. |
| `/terms` | `TermsAndConditions` | Terms content. |
| `/about` | `AboutPage` | About content. |
| `/profile` | `ProfilePage` | Profile display and local/server-backed profile updates, including avatar behavior. |
| `/product-arena` | `ProductArenaLanding` | Gated Product Arena listing and entry point. |
| `/product-arena/host` | `ProductArenaHost` | Gated host challenge management. |
| `/product-arena/host/new` | `ProductChallengeForm` | Gated host challenge creation. |
| `/product-arena/host/:id/edit` | `ProductChallengeForm` | Gated host challenge editing. |
| `/product-arena/:id` | `ProductChallengeDetail` | Gated challenge detail. |
| `/product-arena/:id/submit` | `ProductSubmission` | Gated participant repository submission. |
| `/product-arena/host/:id/submissions` | `ProductArenaHostSubmissions` | Gated host submission review/evaluation. |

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
| Home and login overflow at 390 px | The mobile screenshots show header navigation/content and the login card clipped horizontally. | Confirmed visual defect. Fix responsively without changing route or form behavior. |
| CSS import filename case mismatch | `Compiler.jsx` imports `../styles/compiler.css`, while the tracked file is `styles/Compiler.css`. | Confirmed portability hazard: Windows resolves this case-insensitively; case-sensitive build environments may fail. Correct the import casing and validate on the supported CI/deploy platform in a later implementation phase. |
| Favicon reference is invalid | `index.html` points to `/vite.svg`, which is not present in the tracked frontend assets; its `type` attribute is also not a MIME type. `public/logo.jpg` is emitted in the build. | Confirmed asset/reference defect. Fix deliberately with the intended brand icon. |
| Page styles reset global elements | `Home.css`, `Host.css`, `Monitor.css`, `AboutUs.css`, `Leaderboard.css`, and other page styles target `*`, `body`, `html`, or `#root`; some set global background/font/overflow values. | Confirmed CSS collision risk. Move shared reset/tokens to one owned entry point and scope page styles incrementally. |
| Clickable elements are not consistently semantic | Header navigation uses clickable `span`/`div`; login/password toggle and sign-up use non-button elements; Compiler file tabs use clickable spans; Monitor grade/view icons use click handlers on icons. Login inputs have placeholders but no associated labels. | Confirmed keyboard/screen-reader usability issues. Replace with links/buttons and labelled controls while preserving their actions. |
| Motion preference is not implemented | No `prefers-reduced-motion` rule was found in the frontend styles. | Confirmed accessibility gap. Add reduced-motion treatment and avoid making animation the only status signal. |
| Password reset is a placeholder | Login's reset link displays a local "Password reset link sent!" alert and does not call an API. | Confirmed workflow limitation, not a working password-reset feature. Do not imply otherwise in the redesign; implement a real flow only as separately scoped work. |
| Color contrast is unmeasured | No automated contrast tooling or numeric contrast audit was run. | Unknown, not a confirmed contrast failure. Establish measurable WCAG contrast acceptance before token sign-off. |
| No route-level code splitting | All routed page components are static imports in `App.jsx`. | Confirmed performance opportunity; use route-level lazy imports after shared loading/error states exist. |
| Large fallback image and mixed typography | `src/assets/i.png` is 871,903 B and is imported by the shared header. Styles import several Google Fonts and use mixed Anta/Inter/Quicksand/Orbitron/Arial/monospace fallbacks. | Confirmed asset/typography baseline; optimize only with visual and image-delivery checks. |
| Security documentation has stale statements | Early paragraphs in `DEPLOYMENT.md` and `HTTP_SECURITY.md` say production CSP is not implemented; later dated updates and current middleware describe enforced production CSP. | Confirmed documentation drift. Reconcile text; actual hosted preview origin, final response headers and provider configuration still require authorized verification. |
| No explicit unmatched-route UI | `App.jsx` has no wildcard route. | Confirmed route inventory fact; propose an accessible not-found page while preserving current paths. |

## Audit limits

Only Home and Login were captured across three viewport sizes. API-backed authenticated screens were not populated with fixtures, and no real OAuth exchange, backend interaction, screen-reader run, keyboard-only run, contrast measurement, production CSP browser run, or hosted request was performed. The prior 15-VU run remains approved as a local result only; the hosted capacity blocker is separate and unresolved.
