# CodeClash V2 candidate audit

**22 December 2026 — IMPLEMENTED / VERIFICATION GATES REMAIN**

Reviewed base: `9af54c56f6d9f9698547407632a7acb1b693c250` (`feature/ui-redesign-v2`). Work is isolated on `fix/v2-release-audit`; no production deployment, production branch change, schema migration, real-provider operation or hosted capacity test is authorized.

## Findings and corrections

| Priority | Source | Evidence and resolution |
| --- | --- | --- |
| High | `Backend/unified/src/routes/submissions.js` | A conditional update could return null after a competing finalization, yet the endpoint returned 201 success. Return an explicit duplicate error instead; handle a competing unique-key insertion with a retryable 409. The compiler surfaces the conflict rather than claiming success. Regression tests stub both interleavings. |
| High | `Backend/unified/src/routes/submissions.js`, `routes/leaderboard.js` | Owner authorization alone allowed a Draft to be graded; evaluated drafts could enter public standings. Require Submitted status in the grade and public leaderboard queries, and clear stale draft score/evaluated fields during finalization. Authorization tests cover the predicates. Existing databases with legacy records lacking an explicit Submitted status need an audit before promotion; no migration was performed. |
| High | `src/components/Compiler.jsx` | A disconnected debounced edit was discarded from the outbound update queue; reconnect sent only the preview. Keep the edited snapshot in memory, debounce replay on each reconnect, never transmit untouched templates, suppress sends during submission/expiry/finalization, and label transmissions unconfirmed. A new real Socket.IO polling fixture verifies that only the latest offline edit replays after reconnect. The existing database-backed browser test now checks the same scenario. |
| High | `src/lib/compiler.js`, `src/components/compiler/SubmissionDialog.jsx` | The existing API accepts only one primary source per language, while the workspace preview may include additional files. File creation and submission confirmation now warn about omitted files by name; primary selection is name-based so clearing a primary file cannot silently substitute secondary content. The full multi-file submission format is still unsupported and requires an independently approved API/schema design. |
| Medium | `src/components/Compiler.jsx` | Expired challenges previously still allowed local editing and scheduled transmissions. Lock editing and suppress updates on the expired state; server deadlines remain authoritative. |

The existing preview origin, sandbox and CSP are unchanged. Existing auth modes, feature configuration and schemas are unchanged; Product Arena remains disabled. The new conflict status is an intentional, documented error response, and the new finalized-only query is an intentional integrity constraint.

## Evidence

Dependencies were installed using the unchanged lockfiles; both lockfile Git blob hashes matched the audited base. The checkout was reconstructed from GitHub source and binary files because direct git clone failed certificate verification. No TLS checks were disabled. 220 unchanged source and asset blobs were hash-verified against the base tree; only intentional edits differed among retrieved tracked files.

- Frontend: 55/55 unit tests, lint and production build pass on Node 24.24.0 and the deployment-pinned Node 22.14.0.
- Backend: 289/289 non-database tests pass on both Node 24.24.0 and Node 22.14.0 (including authorization, socket and route tests); the focused authorization suite passes 23/23.
- Browser: 23/23 compiler, route and real Socket.IO transport fixture tests pass, including 320–1440px layouts, warning, and offline replay. API fixtures are not a real application database.
- Executable-preview isolation and design-system showcase passed.
- Both full and production-only npm audits on both package trees reported 0 vulnerabilities.
- Initial full backend attempt (before the last leaderboard query test) reported 289 passed / 5 failed: four real MongoDB connection failures at isolated port 27018 and a missing isolated URI for the MongoDB rate-limit test. A separate explicitly non-database run passed all 289 tests after the final changes. No persistent MongoDB or port 27017 was used.
- Playwright's pinned browser download failed. Browser tests used Chromium 158.0.8127.0 from a disposable separately installed npm browser package via temporary local launch configuration. No project dependency, browser launch config, screenshot or generated output is included in this change.

## Reproduction and pending gates

From the frontend directory after installing both frontend and backend lockfile dependencies:

```sh
node --test test/*.test.js
npm run lint
npm run build
# Start Vite preview on 127.0.0.1:5173 in a separate shell.
npx playwright test compilerWorkspace.spec.js releaseViews.spec.js compilerRealtime.spec.js
npm run test:preview-isolation
# Start Vite dev on 127.0.0.1:4175 for the development-only showcase.
node test/verifyDesignShowcase.mjs
```

The Socket.IO fixture imports the already-pinned backend Socket.IO dependency. It is a transport-level regression, not a database or backend authorization test. Unacknowledged updates are best effort, may be rejected by server room/deadline checks, and cannot guarantee recovery after page reload or a lost browser tab. Final HTTP submission remains authoritative. Extra files are not included in the legacy submission even if they affect the preview: participants must consolidate required code into the primary sources before submission.

Before merging, run the real MongoDB-backed tests and the existing `Backend/unified/scripts/run-phase3b4-browser.mjs` in both test authentication modes with a verified disposable rs0 on loopback 27018, including the updated offline-edit test. Confirm the source of the earlier MongoDB startup problem on the intended local machine; do not modify any existing database or persistent environment. Review actual existing legacy submission statuses without exposing user data. Re-run regression tests if code changes.

Before release, the hosting gates in [DEPLOYMENT.md](../../DEPLOYMENT.md) and the [previous release report](FINAL_RELEASE_READINESS_REPORT.md) remain required: hosted OAuth/Cloudinary, HTTPS/reverse proxy/CSP, isolated runner, Atlas capacity, encrypted backup and restore, cross-browser and manual assistive-technology review. No production-ready claim is made.
