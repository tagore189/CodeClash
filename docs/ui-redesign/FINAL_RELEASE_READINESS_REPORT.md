# CodeClash V2 release review

22 December 2026 · **IMPLEMENTED / VERIFICATION GATES REMAIN**

The core UI is ready for code review. The tested working tree is uncommitted on feature/ui-redesign-v2, based on b452552af1c1430e8319d16b3185fb6f568d02fa. Local tracking and git ls-remote agreed at recovery. No production branch change, deployment, hosted traffic or provider activation occurred.

## Implementation and routes

The unchanged App.jsx declares 27 paths including the wildcard and one development-only route. The following groups cover all declarations.

| Paths | Implementation and coverage |
| --- | --- |
| / | Public shell, responsive illustration and calls to action, corrected stylesheet case and duplicate skip target |
| /about, /terms, /contact | Public content, unique skip targets, contact CSRF header and inline feedback |
| /login, /signup | Labelled authentication forms, headings, existing OAuth entry points. Removed a simulated reset confirmation with no API |
| /auth/callback, /auth/google/callback, /auth/github/callback | Shared loading styles and instance-specific guards. Simulated failure or redirect only |
| /prompt | Participant discovery, search, difficulty, level and join. Fixed filter feedback loop, missing styles, invalid export and polling resets |
| /compiler/:challengeId | 3C.5 recovered textarea IDE, explorer, tabs, instructions, reference, adaptive isolated preview, countdown, clipboard policy, confirmation and redirect |
| /leaderboard | Public scores, contest filtering including all contests, earliest submitted tie order, labelled narrow rows |
| /profile | Profile update, avatar replacement and removal, synchronized theme controls. Email remains read-only |
| /host | 3C.6 verified host identity, own challenges, create/edit, reference images, deadline management and delete confirmations |
| /monitor, /monitor/:challengeId | 3C.7 authorized list and scoped live room, participant filters, inspection, preview, scoring |
| /leaderboard/host, /leaderboard/:level | Shared grading and results, fresh authorized data, stable descending score within levels |
| /product-arena, /product-arena/:id, /product-arena/:id/submit | Unavailable state tested. Landing, detail and submission components remain gated |
| /product-arena/host, /product-arena/host/new, /product-arena/host/:id/edit, /product-arena/host/:id/submissions | Disabled host views tested. Existing management, submission and evaluation code remains gated |
| * | Not-found state |
| /__design-system | Development-only showcase excluded from production. Dedicated showcase script was not rerun |

3C.8 addressed cross-route styles, focus, narrow layouts and authentication presentation. 3C.9 covered integration and performance. 3C.10 records review and release gates. See [architecture](FRONTEND_ARCHITECTURE.md), [design and Monaco decision](DESIGN_SYSTEM.md), [22 final screenshots](final-screenshots/) and [compiler matrix](phase3c5-screenshots/). All captures use synthetic data. Disconnected indicators reflect the isolated fixtures.

## Verification

| Check | Observed result |
| --- | --- |
| npm run lint, npm run build in linking/CodeClash | Passed |
| node --test test/*.test.js | 53 passed including 13 compiler helpers |
| Playwright compilerWorkspace.spec.js and releaseViews.spec.js against Vite preview | 21 passed, 14 compiler and 7 release tests. API fixtures, real Chromium and isolated runner for compiler |
| npm run test:preview-isolation | Passed. Expected sandbox storage, navigation, network, form, popup and CSP denials appeared in output |
| Backend node --test --test-concurrency=3 | 292 passed, 0 skipped on a verified disposable rs0. First attempt had eight failures without explicit test configuration |
| Backend/unified/scripts/run-phase3b4-browser.mjs | Both legacy bearer and test-only cookie modes passed with the local API, Vite, separate runner and synthetic MongoDB. This preceded final visual and room feedback changes |
| npm audit and npm audit --omit=dev | Zero reported vulnerabilities in both frontend and unified backend |
| Import and production review | Relative JS/JSX imports resolved with exact case. No emitted maps or matches for checked showcase, test markers, test password or server secret variable names |
| Git | Reviewed working tree and whitespace. No staging. Unrelated root artifact preserved |

Chromium exercised 320, 390, 768, 1024 and 1440 px. The compiler ran both explicit themes at each width. Other routes used light at 320/1024, dark at 390/1440 and system at 768. Checks measured element edges and scroll widths, accounting for intentional tab scrolling and visually hidden headings. Regression failures included intrinsic Home width, unreadable narrow standings, grading focus loss, a missing 320px test view switch and measurements of hidden table headings. The final rerun passed. Tested editor arrow navigation, restricted external paste, internal copy, drop and context menu, dialog Escape and focus restoration, pending submission lock, retry, theme changes and reduced motion. Manual assistive technology, full contrast certification, touch keyboards and non-Chromium engines remain unverified.

## Integration and security

No persistent backend .env was present. The isolated integration port was initially idle. The previous server-selection failure was not reproduced once the test-owned replica set was ready. Its original cause remains unconfirmed. Tests checked the new process ID and replica set before use on loopback port 27018. No connection to port 27017 was used. Vite proxies same-origin API, uploads and sockets to port 5000.

Real workflows exercised registration, failed and successful login, challenge creation and discovery, level choice, editor changes, live code and preview receipt, reconnect, submission, grading, participant results, profile update, local avatar upload/replacement/removal and logout. The browser harness now runs only its integration spec. Separate tests exercise CSRF, ownership, session invalidation, Socket.IO and gated Product Arena contracts. A local API smoke check verified anonymous, participant and non-owner denials, challenge edits, bulk deadlines, delete, expired and duplicate rejection, invalid grade rejection, fractional scoring, leaderboard and one correctly associated submission. No hosted Cloudinary upload or provider OAuth flow was performed.

Compiler recovery fixed missing Button and Dialog references, nested controls, double prompting, inaccessible panels, disabled HTTP submission during socket loss and inaccurate draft status. API normalization preserves Draft. Review uses explicit grade submission and the server's finite 0–100 range. Clipboard rules deter ordinary paste only. The server decides eligibility. Preview protocol, 500000-byte cap, allow-scripts sandbox, origin/source/channel checks, reset and CSP remain unchanged. Fullscreen remounts the preview. Unacknowledged updates cannot establish durability. Offline edits have no guaranteed replay. The submission contract still transmits the primary HTML, CSS and JS projections. Public challenge and authorized submission lists retain their server limits of 500.

## Measurements

Windows, Node 22.14.0, npm 11.13.0, React 19.2.4, Vite 7.3.8, Tailwind 4.3.5, Playwright 1.66.1, Express 4.22.3, Mongoose 9.13.4, MongoDB 8.2.0 and Socket.IO 4.8.4. No package or lockfile changes. The baseline used an isolated archive of HEAD with the same dependencies.

| Emitted bytes | HEAD | V2 |
| --- | ---: | ---: |
| Entry JS, Vite rounded | 320.11 kB | 321.41 kB |
| Entry gzip | 104.98 kB | 105.41 kB |
| Compiler route JS | 12.88 kB | 18.09 kB |
| All JS | 492826 | 496842 |
| All CSS | 71053 | 58125 |
| Entire dist | 1284051 | 1275139 |

V2 also splits shared compiler helpers (2.80 kB), review (8.38 kB) and host (6.93 kB). The compiler route alone excludes shared chunks. Self-hosted fonts total 110168 bytes. Route splitting, memoized submission rows, scoped listeners, preview memoization and existing polling intervals remain. No runtime memory trace, Lighthouse score or server event latency was measured.

The first standalone smoke setup exited before assertions. The retry with replica set discovery passed. One sequential synthetic client made 60 reads with 75 ms pacing across challenges, submissions and leaderboard on loopback port 5101. Throughput was 8.55 requests/s with 0 unexpected responses. Nearest-rank p50/p95/p99 were 12.51/92.38/352.11 ms during concurrent browser checks. This was a bounded Node smoke run. k6 was unavailable. The [historical 15-VU results](../../load-test/README.md) remain the concurrency reference, including 141.63 raw database operations/s in the 60-second HTTP run. Neither measurement establishes hosted capacity.

## Release gates and rollback

1. Review the uncommitted diff and screenshots. Repeat both integration modes on the reviewed revision with a fresh private replica set, synthetic accounts and empty test ports. Recheck mobile interactions and accessibility with assistive technology.
2. Keep Product Arena and production cookie auth disabled. Separate approval is needed for gated presentation work, role-hint review, provider configuration, repository ingestion and evaluation workers.
3. Follow [deployment preparation](../../DEPLOYMENT.md). Verify the reviewed release SHA, Render build/start commands, health and database readiness, exact CORS origins, trusted proxy hops, TLS, socket upgrades, rate limits, enforced CSP and a distinct approved HTTPS preview runner. Check Atlas access, capacity, cold starts, provider callbacks and Cloudinary replacement/deletion with authorized test assets.
4. Assign backup and restore owners, rehearse encrypted isolated restore, check associations and image retention, and obtain independent authorization before hosted load testing or deployment.
5. For rollback, retain the last reviewed build and compatible configuration, restore that release through the approved manual process, then verify health, auth, challenge access, previews and submissions. No database migration accompanies this UI change. Preserve user records and assets. Never reset the working tree to roll back a release.
