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
| **3C.2 - Shared shell and controls** | Migrate shared navigation/footer and selected accessible primitives (buttons, fields, labels, dialogs, menus, tabs, feedback). Use Lucide consistently. | Keyboard navigation, focus visibility/return, labels, errors and reduced motion pass manual and automated checks; existing navigation and logout semantics remain intact; no auth/API/security changes. |
| **3C.3 - Public and authentication routes** | Migrate Home, About, Contact, Terms, Login, Signup and OAuth callback presentation; introduce route-level lazy loading where beneficial. | All current URLs/callbacks remain unchanged; CSRF, Google/GitHub flows, post-auth redirect and logged-out states pass synthetic integration tests; first-load chunk improvement is measured rather than assumed. |
| **3C.4 - Participant and host workflows** | Migrate challenge listing, compiler, leaderboard, host dashboard, monitor and profile in separate slices. | Deadline handling, code/draft persistence, reconnect, paste/drop policy, submission association, grading, live preview, leaderboard and image behavior pass the workflow matrix. Role-denial and session-invalidation tests remain effective. |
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
