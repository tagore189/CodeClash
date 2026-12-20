# Frontend Architecture Proposal

**Status:** Incremental target for later phases; current application remains unchanged.

## Current shape

The frontend is a JavaScript React/Vite SPA. [`App.jsx`](../../linking/CodeClash/src/App.jsx) declares all routes and statically imports page components. Shared `Header` and `Footer` components are imported by individual pages. `src/api/` contains same-origin API helpers, CSRF, Socket.IO setup, and Product Arena APIs. Styling is mostly page-level CSS with overlapping global selectors. `Compiler` and `Monitor` own their realtime connections and workflow state.

The current frontend is intentionally not being replaced wholesale. Existing route URLs, API endpoints, payloads, role values, socket event names, and security-sensitive preview behavior are compatibility contracts.

## Target source layout

The requested architecture is a destination, not a reason to move every file at once:

```text
src/
  app/                 # router, route elements, suspense/error boundaries
  layouts/             # public, participant, host shells
  components/
    ui/                # design-system primitives
    shared/            # header, footer, feedback, status, loading/empty states
  features/
    auth/
    challenges/
    compiler/
    monitor/
    leaderboard/
    profile/
    productArena/      # remains feature-gated
  hooks/               # reusable lifecycle/data hooks
  context/             # theme and UI feedback; auth/realtime projections only
  lib/                 # formatting, validation and non-API utilities
  styles/              # tokens, one reset, theme and scoped feature styles
  api/                 # preserved endpoint contracts and transport helpers
```

Keep JavaScript. Do not migrate to TypeScript. Do not introduce the entire tree as empty scaffolding; create directories when a real route or shared primitive moves.

## Routing and layout

1. Move route declarations into `app/` without changing any existing URL or parameter. Add an explicit accessible not-found route only as a reviewed UX addition.
2. Define public, participant and host layouts as presentation/navigation shells. Layout guards may redirect for UX, but backend authentication, role checks and resource ownership remain authoritative.
3. Add `React.lazy`/`Suspense` at route boundaries after a stable loading/error fallback exists. Keep high-cost workflows (compiler, monitor, Product Arena) out of the initial public chunk. Product Arena code must remain unloaded or unavailable while its runtime flag is unresolved/disabled.
4. Move shared header/footer ownership to layouts gradually; verify each route retains its current navigation, profile/logout controls, and feature-gated links.

## State and API boundaries

- **Authentication:** introduce an auth context only as a shared view of the existing server-backed identity/session state. Do not make `localStorage.loggedIn` or `localStorage.userType` authoritative. Preserve JWT handling, Google/GitHub callback routes, server role values, logout/session revocation, and the current production prohibition on cookie auth.
- **CSRF:** retain the current token bootstrap and `X-CSRF-Token` behavior for state-changing requests. Keep `credentials` mode and current payload formats. A UI wrapper must not silently omit CSRF headers or turn failed token initialization into a successful-looking mutation.
- **API:** retain `/api` endpoints and current `src/api/` contracts. Consolidation should remove duplication, not rename routes or change error semantics. Keep feature configuration fail-closed.
- **Realtime:** do not create a global socket that outlives its authorized workflow. Preserve challenge-room join checks, reconnect behavior, current draft/preview event names, session revalidation, and `session-invalid` teardown. A future hook may own lifecycle cleanup without changing protocol or server-side authorization.
- **UI state:** centralize theme preference and feedback/toast state. Keep route data, editor buffers, deadlines, and submission state owned close to their workflows. Do not store code, identity, tokens, or authorization decisions in a new convenience store.

## Styling and asset migration

Establish tokens and one root reset in `styles/`; remove page CSS rules for global `html`, `body`, `*`, and `#root` only as each page is migrated and visually checked. Keep legacy CSS until a route is converted, then delete only styles proven unused. Use a single agreed import/layer order; do not let Tailwind preflight silently replace browser defaults mid-migration. Scope editor, preview, and monitor styles so theming does not reach into third-party/editor internals.

Keep image upload/display contracts and Cloudinary URLs intact. The shared header currently imports an 871,903-byte fallback image; evaluate compression, dimensions and caching separately, with the same visual fallback and without converting stored URLs.

## Sensitive workflow boundaries

- `ExecutablePreview` and its separate-origin runner are a security boundary. Do not change sandbox permissions, origins, message schema/channel, size limit, referrer policy, runner CSP, or production CSP as part of a visual refactor.
- Preserve challenge deadlines and server enforcement; client timers are display, not authority.
- Preserve the textarea's paste/drop/context-menu handling unless an editor replacement has equivalent tested enforcement. Monaco is an optional experiment behind a route-level lazy chunk.
- Preserve host-owned grading, participant association, submission persistence, draft/live preview behavior, and leaderboard inclusion rules.
- Keep Product Arena disabled until separate approval; do not alter its feature-flag defaults or API gate.

## Migration sequence and rollback

1. **Foundation:** capture/retain the Phase 3C.0 screenshots and test/bundle baseline; reconcile the stale failing test expectation and known casing/asset defects in a narrowly scoped prerequisite change.
2. **Tokens and global CSS:** add semantic tokens, theme handling and one reset; migrate the shared header/footer and test all three viewport widths. Keep old page CSS as a fallback until route-by-route removal.
3. **Shared controls and public/auth routes:** introduce accessible semantic controls, consistent feedback and public/auth layouts. Keep form endpoints, CSRF, OAuth callbacks and redirect semantics unchanged.
4. **Participant workflow:** migrate challenge listing, compiler and leaderboard; verify deadlines, code files, clipboard restrictions, auto-save, reconnect, submission and participant identity.
5. **Host/realtime workflow:** migrate host management and monitor; verify upload, deadline management, live updates, authorization rejection, grading and leaderboard consistency.
6. **Optional editor/feature work:** evaluate Monaco only after the security and size POC. Keep Product Arena gated; migrate it only after independent feature approval.

Ship small, reviewable route slices. At each slice, compare screenshots and run the route's functional/security regression checks. Roll back by restoring that route to its previous component/layout and removing only the new imports/styles; keep backend contracts and schema unchanged so the UI can revert without data migration. No stage depends on deploying or changing production backend configuration.

## Risks and acceptance gates

| Risk | Mitigation / gate |
| --- | --- |
| CSS cascade changes alter legacy route behavior | Migrate one route at a time; screenshot desktop/tablet/mobile and test overflow before removing old rules. |
| Client layout appears to authorize roles | Keep server route middleware, resource ownership checks and Socket.IO authorization unchanged; test expected 401/403 responses. |
| CSRF/OAuth regression | Exercise login/signup, both OAuth callbacks, logout, and representative state-changing APIs with CSRF verification. |
| Realtime state lost on navigation/reconnect | Test connect, reconnect, room rejoin, draft persistence, live updates and invalidated-session teardown. |
| Preview becomes same-origin or less sandboxed | No protocol edits; rerun the real React preview isolation and production CSP tests on exact origins. |
| Initial bundle grows with Tailwind, primitives or Monaco | Record chunk sizes before and after; lazy-load route-only code; reject unexplained growth and any unsafe CSP workaround. |
| Documentation overstates hosted readiness | Keep the Atlas/provider capacity limitation separate; no hosted performance conclusion or deployment in UI phases. |

Release a migrated route only when its URLs/API contracts are unchanged, relevant regression checks pass, keyboard and reduced-motion behavior are verified, mobile overflow is absent, and no new console/security-policy errors appear.
