# Frontend Workflow Regression Matrix

Use this matrix for each route migration. UI changes may change presentation, not security boundaries, URLs, payloads, event names, persistence, or workflow outcomes. Test evidence is planned acceptance work; Phase 3C.0 did not run authenticated backend workflows.

| Workflow | Existing route/component and contract | Required regression checks |
| --- | --- | --- |
| Public navigation and content | `/`, `/about`, `/contact`, `/terms`; `Home`, `Header`, `AboutUs`, `ContactUs`, `TermsAndConditions`. | Direct-load each existing URL; links remain keyboard-operable; contact form retains its same-origin API contract; layout works at desktop/tablet/mobile. |
| Email/password login and signup | `/login`, `/signup`; `Login`, `Signup`; `/api/auth/...`; current CSRF helper. The current Login reset-password link only displays a local alert and is not a backend workflow. | Valid and invalid form states; submit with CSRF header; no secret/token exposure in UI; existing role-based post-login destination and redirect state remain; errors and loading states announced accessibly. Keep the reset link's current scope explicit unless a real backend flow is separately approved. |
| Google OAuth | `/auth/callback` and `/auth/google/callback`; `GoogleCallback`. | Existing callback URL/query handling and CSRF request remain; server-returned identity/role drives navigation; success, cancellation and failure return to the existing safe route. No real provider credentials in local tests. |
| GitHub OAuth | `/auth/github/callback`; `GitHubCallback`. | Existing callback exchange and CSRF header remain; server-returned identity/role drives navigation; failure does not display a success-shaped state. No real provider credentials in local tests. |
| Logout and session invalidation | Shared `Header`; `/api/auth/logout`; `realtimeSocket.js`; backend `session-invalid`. | Logout sends current CSRF-protected request, clears existing browser auth state even if the server is unavailable, and navigates to `/`; revoked sessions close their sockets and cannot continue protected actions. |
| Host challenge management | `/host`; `Host`; `api/challenges.js`. | Backend requires host role for create/edit/delete/deadline reassignment; participant/anonymous requests remain rejected. Preserve title/difficulty/duration/end fields, image `FormData`, confirmation, edit state, displayed countdown and deadline reassignment. |
| Challenge discovery and level choice | `/prompt`; `PromptPage`; challenge APIs and per-challenge selected-level state. | Preserve challenge list/detail, level selection, login redirect, post-auth return and navigation to `/compiler/:challengeId`; expired challenges cannot be entered. Keep challenge identifiers and selected difficulty associated correctly. |
| Compiler load and deadlines | `/compiler/:challengeId`; `Compiler`; `getChallengeById`. | Correct challenge and files load; missing/expired challenge state remains clear; server still enforces deadline and participation rules. Client timer is display-only and cannot authorize submission. |
| Editor, paste policy and preview | `Compiler`, `ExecutablePreview`, preview runner. | Preserve multi-file add/remove/tab behavior; textarea external paste/drop/context-menu restrictions; HTML/CSS/JS preview updates; one-second code-update and two-second preview-update debounce; sandbox, exact origins, channel/schema/size checks and production CSP. Do not change protocol or grant same-origin access. |
| Draft/reconnect and live host view | `Compiler`, `Monitor`, `realtimeSocket.js`, backend Socket.IO authorization. | Connect, authorized room join, disconnect/reconnect, draft update, preview update and host receipt; unauthorized room joins/updates remain rejected; session revalidation and `session-invalid` teardown remain. Do not infer server event latency from client sends. |
| Submission persistence and association | `Compiler` submission call; backend submissions route/model. | One intentional submit creates one persisted record; duplicate submission behavior remains as implemented; server identity/challenge association is authoritative; participant A cannot submit as participant B; failure/401/403/429 states remain explicit. |
| Host monitoring and grading | `/monitor`, `/monitor/:challengeId`; `Monitor`; `api/leaderboard.js`. | Only hosts can monitor and grade; challenge filter is correct; drafts are not treated as completed graded submissions; code review uses the correct participant/challenge; score persists after refresh. |
| Leaderboards | `/leaderboard`, `/leaderboard/host`, `/leaderboard/:level`; `Leaderboard`, `LeaderboardHost`. | Participant and host views retain their existing data/filters; graded records appear once; drafts/ungraded rows follow current rules; monitor-to-host-leaderboard navigation keeps intended filter/state. |
| Profile and image behavior | `/profile`; `ProfileSettings`; image API/storage adapter. | Preserve username/avatar update behavior, upload request and Cloudinary-backed URL display/fallback. Verify file type/size errors and do not silently substitute ephemeral local storage. |
| Product Arena feature gate | Seven `/product-arena...` routes; `App.jsx`, `featureConfig.js`, `api/productArena.js`. | Unresolved or disabled configuration keeps routes unavailable and API calls blocked; backend role checks remain. When separately approved in the future, test host authoring/editing, AI draft/improvement review, participant GitHub repository submission, host evaluation/finalization. Do not enable it during this redesign. |
| Responsive/accessibility behavior | Shared controls and all migrated routes. | At 1440, 768 and 390 CSS pixels: no horizontal overflow; keyboard-only navigation, visible focus, semantic names/labels, dialog focus management, reduced motion and measured WCAG AA contrast pass. Include loading, empty, disabled, error and success states. |

## Existing automated coverage and baseline

Existing frontend unit tests are `leaderboard.test.js`, `productArenaEvaluationState.test.js`, `productArenaFeatureConfig.test.js`, `productArenaRouteRace.test.js`, and `realtimeSocket.test.js`. The current recorded run was **27 passed / 1 failed / 28 total**; the failure is a stale expected feature-config object that omits `executablePreviewOrigin: null`. Frontend lint passed and a Vite production build passed to an isolated temporary directory. Existing E2E/preview-isolation workflows were not run in this audit.

The existing E2E files include `e2e/phase3b4.spec.js` and `e2e/preview-isolation.mjs`. They do not replace the per-workflow checks above. Use synthetic identities and isolated local services only; do not use port 27017, hosted services, production credentials, or real participant data.

## Security invariants

- The backend, not local role state or route visibility, authorizes users and resources.
- CSRF headers, OAuth callback contracts, current bearer/session mode, and production cookie-auth prohibition remain.
- Socket.IO authorization, room ownership, session revalidation and immediate invalidation remain.
- Challenge deadlines and server submission validation remain authoritative.
- Executable previews keep the existing separate origin, minimum sandbox, strict message boundary and enforced production CSP.
- Product Arena remains disabled by default and server/API gated.
