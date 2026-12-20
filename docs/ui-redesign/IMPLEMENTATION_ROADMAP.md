# Frontend Redesign V2 Roadmap

- **Phase 3C.0 result:** audit and preparation complete; implementation is not authorized by this document.
- **Baseline:** `cc373290fd95cb6139fc1afaafa3702dc69fbf8f` on `feature/ui-redesign-v2`.
- **Readiness:** **READY WITH GATES** to begin Phase 3C.1 after review. The hosted capacity blocker remains unresolved, but no hosted work is needed or authorized for this UI initiative.

## Before implementation

Keep the Phase 3C.0 screenshots and measurements as the comparison baseline. The current frontend tests are not all green: 27/28 pass, with one stale feature-config deep-equality expectation. There is also a CSS filename case mismatch and an invalid favicon reference. Resolve or explicitly track these as small, separately reviewed prerequisites; do not hide them in a broad redesign diff.

## Incremental stages

| Stage | Scope | Exit criteria |
| --- | --- | --- |
| **3C.1 - Design foundation** | Approve token palette and contrast matrix; add light/dark/system token implementation, one global reset and reduced-motion behavior. Decide Tailwind Vite integration without changing route behavior. | Contrast checks meet WCAG AA for text and meaningful controls; no `html/body/#root` style collision from migrated pages; theme and system preference work without changing auth storage; screenshots show no overflow at 1440, 768 and 390 px; lint/build pass. |
| **3C.2 - Shared shell and controls** | Migrate shared navigation/footer and selected accessible primitives (buttons, fields, labels, dialogs, menus, tabs, feedback). Use Lucide consistently. | Keyboard navigation, focus visibility/return, labels, errors and reduced motion pass manual and automated checks; existing navigation and logout semantics remain intact; no auth/API/security changes. |
| **3C.3 - Public and authentication routes** | Migrate Home, About, Contact, Terms, Login, Signup and OAuth callback presentation; introduce route-level lazy loading where beneficial. | All current URLs/callbacks remain unchanged; CSRF, Google/GitHub flows, post-auth redirect and logged-out states pass synthetic integration tests; first-load chunk improvement is measured rather than assumed. |
| **3C.4 - Participant and host workflows** | Migrate challenge listing, compiler, leaderboard, host dashboard, monitor and profile in separate slices. | Deadline handling, code/draft persistence, reconnect, paste/drop policy, submission association, grading, live preview, leaderboard and image behavior pass the workflow matrix. Role-denial and session-invalidation tests remain effective. |
| **3C.4a - Optional editor evaluation** | If separately approved, prototype Monaco in a lazy-loaded editor chunk; keep the textarea fallback until acceptance. | Production CSP permits only the already-approved worker paths; no `unsafe-eval` or CSP widening; clipboard restrictions, keyboard/mobile accessibility, worker loading, bundle cost, draft/reconnect and fallback are verified. No benefit is presumed. |
| **3C.5 - Gated Product Arena and cleanup** | Migrate Product Arena presentation only if its separate runtime gate remains unchanged and independent feature approval exists. Remove legacy CSS only after usage checks. | Disabled/unresolved config continues to block routes and API calls. Product Arena remains disabled unless separately authorized; AI/repository/evaluation flows are regression-tested before any later enablement. |

The stage numbering is a proposed sequencing aid; it does not authorize Product Arena enablement, backend changes, dependency installation, production configuration, or deployment.

## Dependency decisions to make later

- **Tailwind:** evaluate `tailwindcss` plus `@tailwindcss/vite` against Vite 7 and the existing CSS cascade; add only with an approved dependency diff.
- **shadcn/ui:** generate only selected primitives after choosing a compatible primitive backend. Generated code is local application code. Keep JavaScript; no TypeScript conversion.
- **Lucide React:** already present (`0.525.0`); no new package is needed to standardize icons.
- **Monaco:** optional; `monaco-editor` and a React integration wrapper may be proposed only after a worker/CSP and bundle-size POC. Do not install in Phase 3C.0.
- **Fonts:** prefer approved self-hosted Geist and JetBrains Mono WOFF2 files with license review; do not add a runtime font service requirement.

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
