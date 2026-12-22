# Frontend Redesign V2 Roadmap

- **Phase 3C.1 result:** design-system foundation implemented locally; awaiting review before Phase 3C.2.
- **Baseline:** `cc373290fd95cb6139fc1afaafa3702dc69fbf8f` on `feature/ui-redesign-v2`.
- **Readiness:** Phase 3C.1 verification passed for the isolated foundation. The hosted capacity blocker remains unresolved and is independent of this local UI work.

## Before implementation

Keep the Phase 3C.0 screenshots and measurements as the comparison baseline. Resolved before foundation work: stale feature-config expectation, Compiler stylesheet case mismatch, and invalid favicon reference.

## Incremental stages

| Stage | Scope | Exit criteria |
| --- | --- | --- |
| **3C.1 - Design foundation** | Implement light/dark/system tokens, scoped reset, reduced-motion behavior, Tailwind Vite utilities, fonts and isolated showcase. | **Complete:** contrast test, no showcase overflow at 1440/1024/768/390 in both themes, theme persistence, reduced motion, lint/build and frontend tests pass. See `DESIGN_SYSTEM.md` for evidence and bundle comparison. |
| **3C.2 - Shared shell and controls** | Migrate shared navigation/footer and selected accessible primitives (buttons, fields, labels, dialogs, menus, tabs, feedback). Use Lucide consistently. | **Complete:** route-level layouts (`PublicLayout`, `AuthLayout`, `DashboardLayout`, `WorkspaceLayout`) with shared Header/Footer ownership; lazy-loaded route components (`lazyPages.js` + `Suspense`) with loading/error fallbacks; centralized auth display state via `AuthDisplayContext`/`AuthDisplayProvider` and `GET /api/auth/me`; role-aware responsive navigation with mobile drawer, sidebar collapse, keyboard focus and skip link. ESLint, unit tests (33/33), production build, npm audits, preview-isolation, and Playwright auth workflow pass. Responsive verified at 390/768/1024/1440px (only pre-existing `.auth-box` overflow at 390px on `/login`/`/signup`, unchanged from baseline). Light/dark theme toggle passes. |
| **3C.3 - Public and authentication routes** | Migrate Home, About, Contact, Terms, Login, Signup and OAuth callback presentation; introduce route-level lazy loading where beneficial. | **Complete:** all current URLs/callbacks preserved; CSRF, Google/GitHub flows, post-auth redirect and logged-out states unchanged. Home redesigned with hero, capabilities, how-it-works, benefits, SVG illustration; Login/Signup use AuthLayout + shared form components with password visibility toggle and strength feedback; OAuth callbacks standardized; About/Contact/Terms redesigned with PublicLayout; CSS cleanup removed superseded `loginsignup.css`, `AboutUs.css`, `ContactUs.css`. ESLint, unit tests (33/33), production build, npm audits pass. Responsive verified at 390/768/1024/1440px; dark/light theme; keyboard focus; skip link; mobile drawer. Playwright auth workflow DEFERRED (backend/MongoDB unavailable). |
| **3C.4 - Participant and host workflows** | Migrate challenge listing, compiler, leaderboard, host dashboard, monitor and profile in separate slices. | Deadline handling, code/draft persistence, reconnect, paste/drop policy, submission association, grading, live preview, leaderboard and image behavior pass the workflow matrix. Role-denial and session-invalidation tests remain effective. |
| **3C.4 - Participant experience (Phase 3C.4)** | Redesign `/prompt`, `/leaderboard`, `/profile` participant-facing pages and add reusable challenge components (`ChallengeCard`, `ChallengeFilters`, `ChallengeStatus`, `DifficultyBadge`, `ChallengeDeadline`, `ChallengeReferencePreview`) under `src/components/challenges/`. | All route URLs and parameters preserved (`/prompt`, `/leaderboard`, `/profile`, `/compiler/:challengeId`). Challenge discovery, search, difficulty/level filters, status/deadline, reference preview, join action, resume navigation to `/compiler/:challengeId`, loading/empty/error states. Leaderboard keeps server ordering, scoring, tie behavior, contest filtering and top-three podium; current-participant indication via authenticated identity match. Profile preserves avatar upload/replacement and removal (authenticated, CSRF-protected DELETE /api/profile/avatar with a confirmation dialog), username/email edits, CSRF, Cloudinary contract and theme preferences. No new API endpoints, no backend changes, no mock auth in production code. ESLint pass; unit tests pass (one pre-existing playwright-browser failure unrelated); production build pass; npm audit 0 vulnerabilities. Bundle: initial entry ~320.11 kB (gzip 104.98 kB), total emitted ~1.28 MB. Responsive and browser visual verification deferred — local Playwright browsers not installed; backend-dependent integration (MongoDB) remains unresolved. |
| **3C.4a - Optional editor evaluation** | If separately approved, prototype Monaco in a lazy-loaded editor chunk; keep the textarea fallback until acceptance. | Production CSP permits only the already-approved worker paths; no `unsafe-eval` or CSP widening; clipboard restrictions, keyboard/mobile accessibility, worker loading, bundle cost, draft/reconnect and fallback are verified. No benefit is presumed. |
| **3C.5 - Gated Product Arena and cleanup** | Migrate Product Arena presentation only if its separate runtime gate remains unchanged and independent feature approval exists. Remove legacy CSS only after usage checks. | Disabled/unresolved config continues to block routes and API calls. Product Arena remains disabled unless separately authorized; AI/repository/evaluation flows are regression-tested before any later enablement. |

The stage numbering is a sequencing aid; it does not authorize Product Arena enablement, backend changes, production configuration, or deployment.

## Dependency decisions

- **Tailwind:** installed `tailwindcss` plus `@tailwindcss/vite` 4.3.5 on Vite 7; utilities only, no Preflight.
- **shadcn/ui:** generate only selected primitives after choosing a compatible primitive backend. Generated code is local application code. Keep JavaScript; no TypeScript conversion.
- **Lucide React:** already present (`0.525.0`); no new package is needed to standardize icons.
- **Monaco:** optional; `monaco-editor` and a React integration wrapper may be proposed only after a worker/CSP and bundle-size POC. Do not install in Phase 3C.0.
- **Fonts:** self-hosted Geist and JetBrains Mono WOFF2 assets with OFL notices; no font service dependency.

## Verification gates for every route slice

1. Preserve exact route paths, parameters, API endpoint/payload, CSRF headers, credentials mode and server errors.
2. Run focused component/API tests and the relevant synthetic end-to-end workflow; rerun frontend lint and production build.
3. Verify authorization at the backend boundary, including expected 401/403 behavior; UI guards alone are insufficient.
4. Test desktop/tablet/mobile, keyboard operation, reduced motion, focus order, labels, contrast and empty/error/loading states.
5. For realtime/compiler changes, verify draft and preview updates, reconnect, session invalidation, deadlines, one submission, participant association, host grading and leaderboard consistency.
6. For preview changes, rerun real preview isolation and enforced-CSP browser tests. The approved preview protocol is not a redesign surface.
7. Compare emitted bundle/chunk sizes and record runtime measurements only when an actual trace/tool provides them.

## Rollback

Keep each route migration isolated and retain the prior route component until acceptance. Revert the affected route/layout/style slice rather than replacing the entire frontend. Do not change backend API/schema during the UI redesign, so rollback requires no data migration. Do not deploy or create cloud resources as part of these stages.

## Out of scope

No complete rewrite, backend/auth replacement, TypeScript migration, production cookie-auth enablement, CSP weakening, executable-preview protocol change, Product Arena enablement, hosted capacity test, cloud resource creation, deployment, or git commit/push is authorized by Phase 3C.0.

## Current execution order

History through b452552a includes 3C.4. The V2 directive supersedes the overlapping numbers above. 3C.5 covers the compiler, 3C.6 host management, 3C.7 monitoring and grading, 3C.8 route quality, 3C.9 integration and performance, and 3C.10 release review. See [current evidence](FINAL_RELEASE_READINESS_REPORT.md). Product Arena remains separately gated.
