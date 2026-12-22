# Frontend Workflow Regression Matrix

See [V2 verification](FINAL_RELEASE_READINESS_REPORT.md) for updated results. Run frontend Node tests separately. With a preview server on 127.0.0.1 port 5173, run `npm run test:e2e -- compilerWorkspace.spec.js releaseViews.spec.js` for isolated browser fixtures. The separate run-phase3b4-browser.mjs harness targets only phase3b4.spec.js and requires a verified disposable rs0 on 27018. It creates synthetic hosts for both test auth modes. Never point it at an existing database.

Use this matrix for each route migration. UI changes may change presentation, not security boundaries, URLs, payloads, event names, persistence, or workflow outcomes. Test evidence is planned acceptance work; Phase 3C.0 did not run authenticated backend workflows.

## Phase 3C.2 results

Implemented on `feature/ui-redesign-v2` against commit `bf38a7cf`. Shared layouts (`PublicLayout`, `AuthLayout`, `DashboardLayout`, `WorkspaceLayout`) own Header/Footer; route components lazy-load via `lazyPages.js` with `Suspense` loading/error fallbacks; `AuthDisplayContext`/`AuthDisplayProvider` centralizes auth display state verified by `GET /api/auth/me`; role-aware responsive navigation with mobile drawer and sidebar collapse. All 25 baseline application routes preserved (OAuth aliases, monitor aliases, leaderboard aliases, all seven Product Arena routes unchanged); new `*` catch-all `NotFoundPage` added. Product Arena remains disabled.

Verification: ESLint pass; unit tests 33/33; Vite production build pass (initial entry 318,681 B; total JS 478,822 B; CSS 76,761 B; total emitted 1,276,609 B); npm audits 0 vulnerabilities; preview-isolation browser test pass; Playwright auth workflow (`legacy-bearer` mode) pass — login → challenge → Socket.IO realtime → submission → grade → leaderboard → logout → session revocation; responsive at 390/768/1024/1440px with only the pre-existing `.auth-box` overflow at 390px on `/login`/`/signup` (baseline CSS unchanged). Light/dark theme and keyboard focus pass.

## Phase 3C.3 results

Public and authentication pages redesigned on `feature/ui-redesign-v2`, preserving all Phase 3C.2 implementation. Hybrid Premium design: dark-first neutral backgrounds, indigo primary accents, Geist interface typography, JetBrains Mono for code, refined borders, subtle shadows, minimal motion.

Routes/pages migrated:
- `/` (Home): hero with "Code. Compete. Create.", Explore Challenges and Host a Contest actions, original SVG product workspace illustration, capabilities, how-it-works, participant/host benefits. Uses `PublicLayout`; floating-code animations removed.
- `/login`: `AuthLayout` + shared `Input`/`Label`/`Button`/`Alert`. Email/password with accessible labels, password visibility toggle, Google/GitHub OAuth, registration link, inline validation, loading/disabled states. All auth handlers, CSRF, redirects, role behavior, API contracts preserved.
- `/signup`: `AuthLayout` + shared form components. Email/password, password strength feedback, server-side validation, Google OAuth, success handling. No unsupported fields added.
- `/auth/google/callback`, `/auth/github/callback`: standardized loading/success/failure with `Spinner`/`Alert`/`Button`. All callback URLs, OAuth exchanges, auth logic, redirect behavior preserved.
- `/about`, `/contact`, `/terms`: `PublicLayout` + prose typography/shared form components. All legal content preserved; no invented contact details.

Verification: ESLint pass; unit tests 33/33; Vite production build pass (initial entry 319,137 B; total JS 484,143 B; CSS 73,541 B; total emitted 1,278,710 B); npm audits 0 vulnerabilities; 30/30 Playwright responsive checks at 390/768/1024/1440px (no horizontal overflow; `overflow-x: hidden` on `html`; dark/light theme; accessible labels; password toggle; keyboard nav; skip link; mobile drawer). CSS cleanup removed superseded `loginsignup.css`, `AboutUs.css`, `ContactUs.css` (confirmed no remaining imports); no legacy styles for participant/compiler/host/monitoring removed.

Deferred: Playwright `e2e/phase3b4.spec.js` auth workflow and real OAuth exchange require a seeded backend with MongoDB; local MongoDB connectivity unresolved. Not reported as passed.

Product Arena remains disabled; `PRODUCT_ARENA_ENABLED=false`; routes/API gated unchanged.

## Phase 3C.4 results

Participant-facing pages redesigned on `feature/ui-redesign-v2`, preserving all Phase 3C.2 and 3C.3 implementation. Hybrid Premium design: dark-first neutral backgrounds, indigo primary accents, Geist interface typography, JetBrains Mono for code, refined borders, subtle shadows, minimal motion.

Routes/pages migrated:
- `/prompt` (PromptPage): participant workspace with challenge discovery, search, difficulty/level filters, per-challenge status and deadline, reference image preview, per-challenge level choice, join action, and navigation to `/compiler/:challengeId`. Loading, empty and error states. Level selection and deadline enforcement preserved (client timer is display-only; server authoritative). Polling preserved at 5s.
- `/leaderboard` (Leaderboard): ranking hierarchy with top-three podium when sufficient graded data exists, responsive ranking table, existing contest selector/filter, score and submission status, current-participant indication where authenticated identity matches, loading/empty/error states. Server-provided ordering, score calculation, tie behavior, filtering and authorization preserved. Polling preserved at 10s.
- `/profile` (ProfileSettings): profile avatar, existing account information (username editable, email read-only), avatar upload/replacement and removal, inline validation, loading/success/error feedback, theme preferences. Existing API contracts, Cloudinary behavior, image validation and CSRF protection preserved. Avatar removal uses the existing authenticated DELETE /api/profile/avatar endpoint with a confirmation dialog; Cloudinary cleanup is owned by the backend. No unsupported account fields added.

New reusable components (`src/components/challenges/`): `ChallengeCard`, `ChallengeFilters`, `ChallengeStatus`, `DifficultyBadge`, `ChallengeDeadline`, `ChallengeReferencePreview`. Built on Phase 3C.1 shared UI primitives (Button, Badge, Card, Alert, Spinner, EmptyState, ErrorState, Dialog, Select, Input, Label, Avatar, ThemePicker).

Verification: ESLint pass; unit tests 40/41 (one pre-existing failure: `verifyDesignShowcase.mjs` requires Playwright browsers not installed locally; it is unrelated to this change); production build pass; npm audit 0 vulnerabilities. Avatar removal regression coverage is in `test/profileAvatarRemoval.test.js` (mocked API: success deletes with auth+CSRF, 404 propagates, and 500-without-body yields generic failure). Backend-dependent integration tests remain DEFERRED — MongoDB connectivity unresolved; no production backend access.

Product Arena remains disabled; routes/API gated unchanged.

| Workflow | Existing route/component and contract | Required regression checks |
| --- | --- | --- |
| Public navigation and content | `/`, `/about`, `/contact`, `/terms`; `Home`, `AboutUs`, `ContactUs`, `TermsAndConditions`; `PublicLayout`. | Direct-load each existing URL; links keyboard-operable; contact form same-origin API contract; works at desktop/tablet/mobile; no horizontal overflow at 390/768/1024/1440px. |
| Email/password login and signup | `/login`, `/signup`; `Login`, `Signup`; `/api/auth/...`; current CSRF helper. | Valid/invalid form states; submit with CSRF header; no secret/token exposure; role-based post-login destination and redirect state remain; errors/loading states announced accessibly; password visibility toggle works; password strength feedback present. |
| Google OAuth | `/auth/callback` and `/auth/google/callback`; `GoogleCallback`. | Existing callback URL/query handling and CSRF request remain; server-returned identity/role drives navigation; success/cancellation/failure return to safe route. No real provider credentials in local tests. |
| GitHub OAuth | `/auth/github/callback`; `GitHubCallback`. | Existing callback exchange and CSRF header remain; server-returned identity/role drives navigation; failure does not display success-shaped state. No real provider credentials in local tests. |

## Existing automated coverage and Phase 3C.1 results
| Logout and session invalidation | Shared `Header`; `/api/auth/logout`; `realtimeSocket.js`; backend `session-invalid`. | Logout sends current CSRF-protected request, clears existing browser auth state even if the server is unavailable, and navigates to `/`; revoked sessions close their sockets and cannot continue protected actions. |
| Host challenge management | `/host`; `Host`; `api/challenges.js`. | Backend requires host role for create/edit/delete/deadline reassignment; participant/anonymous requests remain rejected. Preserve title/difficulty/duration/end fields, image `FormData`, confirmation, edit state, displayed countdown and deadline reassignment. |
| Challenge discovery and level choice | `/prompt`; `PromptPage`; challenge APIs and per-challenge selected-level state. | Preserve challenge list/detail, level selection, login redirect, post-auth return and navigation to `/compiler/:challengeId`; expired challenges cannot be entered. Keep challenge identifiers and selected difficulty associated correctly. |
| Compiler load and deadlines | `/compiler/:challengeId`; `Compiler`; `getChallengeById`. | Correct challenge and files load; missing/expired challenge state remains clear; server still enforces deadline and participation rules. Client timer is display-only and cannot authorize submission. |
| Editor, paste policy and preview | `Compiler`, `ExecutablePreview`, preview runner. | Preserve multi-file add/remove/tab behavior; textarea external paste/drop/context-menu restrictions; HTML/CSS/JS preview updates; one-second code-update and two-second preview-update debounce; sandbox, exact origins, channel/schema/size checks and production CSP. Do not change protocol or grant same-origin access. |
| Draft/reconnect and live host view | `Compiler`, `Monitor`, `realtimeSocket.js`, backend Socket.IO authorization. | Connect, authorized room join, disconnect/reconnect, draft update, preview update and host receipt; unauthorized room joins/updates remain rejected; session revalidation and `session-invalid` teardown remain. Do not infer server event latency from client sends. |
| Submission persistence and association | `Compiler` submission call; backend submissions route/model. | One intentional submit creates one persisted record; duplicate submission behavior remains as implemented; server identity/challenge association is authoritative; participant A cannot submit as participant B; failure/401/403/429 states remain explicit. |
| Host monitoring and grading | `/monitor`, `/monitor/:challengeId`; `Monitor`; `api/leaderboard.js`. | Only hosts can monitor and grade; challenge filter is correct; drafts are not treated as completed graded submissions; code review uses the correct participant/challenge; score persists after refresh. |
| Leaderboards | `/leaderboard`, `/leaderboard/host`, `/leaderboard/:level`; `Leaderboard`, `LeaderboardHost`. | Participant and host views retain their existing data/filters; graded records appear once; drafts/ungraded rows follow current rules; monitor-to-host-leaderboard navigation keeps intended filter/state. |
| Profile and image behavior | `/profile`; `ProfileSettings`; image API/storage adapter. | Preserve username/avatar update behavior, upload request, avatar removal (DELETE /api/profile/avatar with confirmation dialog) and Cloudinary-backed URL display/fallback. Verify file type/size errors and do not silently substitute ephemeral local storage. |
| Product Arena feature gate | Seven `/product-arena...` routes; `App.jsx`, `featureConfig.js`, `api/productArena.js`. | Unresolved or disabled configuration keeps routes unavailable and API calls blocked; backend role checks remain. When separately approved in the future, test host authoring/editing, AI draft/improvement review, participant GitHub repository submission, host evaluation/finalization. Do not enable it during this redesign. |
| Responsive/accessibility behavior | Shared controls and all migrated routes. | At 1440, 768 and 390 CSS pixels: no horizontal overflow; keyboard-only navigation, visible focus, semantic names/labels, dialog focus management, reduced motion and measured WCAG AA contrast pass. Include loading, empty, disabled, error and success states. |

## Existing automated coverage and Phase 3C.1 results

The Phase 3C.0 baseline had **27 passed / 1 failed / 28 total** because a stale expected feature-config object omitted `executablePreviewOrigin: null`. That expectation was corrected without changing runtime behavior. The latest frontend run, including `designSystem.test.js`, passed **30/30**; ESLint, production build, and full/production-only npm audits passed. The original existing suites remain `leaderboard.test.js`, `productArenaEvaluationState.test.js`, `productArenaFeatureConfig.test.js`, `productArenaRouteRace.test.js`, and `realtimeSocket.test.js`.

The new Node test measures 14 selected foreground/background pairs at 4.5:1 and six control-boundary/focus pairs at 3:1 or better, and verifies theme storage is separate from auth state. A separate local Chromium check covered the development-only showcase at 390, 768, 1024, and 1440 CSS pixels in dark and light themes: no horizontal overflow, local font load, system theme changes, menu arrow-key behavior, dialog/drawer focus and Escape close, reduced-motion animation, and no uncaught page errors. Its screenshots are in `phase3c1-screenshots/`. These checks cover the showcase only; no authenticated application workflow or production CSP behavior was exercised in this phase.

The existing E2E files include `e2e/phase3b4.spec.js` and `e2e/preview-isolation.mjs`. They do not replace the per-workflow checks above. Use synthetic identities and isolated local services only; do not use port 27017, hosted services, production credentials, or real participant data.

## Security invariants

- The backend, not local role state or route visibility, authorizes users and resources.
- CSRF headers, OAuth callback contracts, current bearer/session mode, and production cookie-auth prohibition remain.
- Socket.IO authorization, room ownership, session revalidation and immediate invalidation remain.
- Challenge deadlines and server submission validation remain authoritative.
- Executable previews keep the existing separate origin, minimum sandbox, strict message boundary and enforced production CSP.
- Product Arena remains disabled by default and server/API gated.
