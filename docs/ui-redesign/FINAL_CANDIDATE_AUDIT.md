# CodeClash V2 candidate audit

**22 December 2026 — IMPLEMENTED / VERIFICATION GATES REMAIN**

Reviewed base: `9af54c56f6d9f9698547407632a7acb1b693c250` (`feature/ui-redesign-v2`). Work is isolated on `fix/v2-release-audit`; no production deployment, production branch change, schema migration, real-provider operation or hosted capacity test is authorized.

## Findings and corrections

| Priority | Source | Evidence and resolution |
| --- | --- | --- |
| High | `Backend/unified/src/routes/submissions.js` | A conditional update could return null after a competing finalization, yet the endpoint returned 201 success. Return an explicit duplicate error instead; handle a competing unique-key insertion with a retryable 409. The compiler surfaces the conflict rather than claiming success. Regression tests stub both interleavings. |
| High | `Backend/unified/src/routes/submissions.js`, `routes/leaderboard.js` | Owner authorization alone allowed a Draft to be graded; evaluated drafts could enter public standings. Require Submitted status in the grade and public leaderboard queries, and clear stale draft score/evaluated fields during finalization. Authorization tests cover the predicates. Existing databases with legacy records lacking an explicit Submitted status need an audit before promotion; no migration was performed. |
| High | `src/components/Compiler.jsx` | A disconnected debounced edit was discarded from the outbound update queue; reconnect sent only the preview. Keep the edited snapshot in memory, debounce replay on each reconnect, never transmit untouched templates, suppress sends during submission/expiry/finalization, and label transmissions unconfirmed. A new real Socket.IO polling fixture verifies that only the latest offline edit replays after reconnect. The existing database-backed browser test now checks the same scenario. |
| High | `src/lib/compiler.js`, `src/components/compiler/SubmissionDialog.jsx` | The initial audit warned about extra files omitted by the three-field format. The approved follow-up preserves every submitted file as described below. |
| Medium | `src/components/Compiler.jsx` | Expired challenges previously still allowed local editing and scheduled transmissions. Lock editing and suppress updates on the expired state; server deadlines remain authoritative. |

The existing preview origin, sandbox and CSP are unchanged. Authentication and feature flags are unchanged. Product Arena remains disabled. The new conflict status is an intentional, documented error response, and the new finalized-only query is an intentional integrity constraint.

## Multi-file draft recovery

The compiler now sends the ordered sourceFiles snapshot over Socket.IO. The server applies the same validation and primary-file selection as final submission. Acknowledgment follows the draft database write. Only the owning participant can retrieve their draft via GET /api/submissions/draft/:contestId. The editor waits for recovery before enabling changes. Older drafts overlay their primary fields onto the challenge templates. An older autosave cannot replace an existing multi-file draft.

Wait for **Draft saved** before closing the tab. Unsaved offline edits remain in memory. Simultaneous editing in multiple tabs has no conflict resolution. The host's live code view still carries primary sources. Final review loads the full snapshot. Deploy the compatible backend first.

Local verification used a disposable MongoDB 7.0.14 replica set and Chromium 158. All 300 backend tests, 60 frontend tests and 25 browser fixtures passed. Both authentication workflows exercised reload before submission. Lint, build, preview isolation and the design showcase passed. The fixture API routes now match the Vite API origin without intercepting JavaScript modules under /src/api/.

With both lockfiles installed and a disposable rs0 on 127.0.0.1 port 27018, run `node scripts/verify-local-drafts.mjs` from Backend/unified. Ten concurrent synthetic participants passed save, reconnect, recovery, legacy overwrite rejection, HTTP submission, late autosave rejection, file review and grading. This is a functional smoke test. Hosted capacity remains unmeasured.

A separate synthetic status audit counted one Draft, one Submitted and two unknown records. A local mongodump archive encrypted with AES-256-GCM was decrypted and restored to a separate database with mongorestore. All four documents matched. Repeat the audit and recovery rehearsal on authorized staging data before promotion.

## Multi-file final submissions on 22 December 2026

The approved change builds on `726740bc`. No migration or backfill runs. Deploy the compatible API before the new client during a future rollout. The old API rejects the new field. Never retry by silently dropping additional files. A rollback to the older UI will show primary sources only.

- `POST /api/submissions` accepts either the original individual code fields or an ordered `sourceFiles` array of objects containing only `filename` and `content`. The compiler submits the array. The server derives primary code fields for older readers. Names are unique and case-sensitive. Empty source text is preserved.
- Limits match challenge files, with 1–20 files, 128 characters per filename, 100,000 characters per source and 1,500,000 UTF-8 bytes of serialized file JSON. Paths and control characters are rejected. The isolated preview retains its separate 500,000-byte document limit.
- `GET /api/submissions` omits snapshot contents but includes names and the existing primary fields. `GET /api/submissions/:id/files` returns the snapshot to the owning host for finalized submissions only. The review dialog checks file count and names in order and withholds grading controls if loading fails or the response is incomplete. Old records retain their existing language tabs.
- The editor and review use the same single-page preview with one primary HTML document and ordered styles and scripts. Other HTML files remain available as source. This does not implement a multi-page server or module bundler.
- The initial implementation retained only primary draft fields. The recovery change above supersedes this behavior. Only explicit drafts can be changed through autosave or finalized via HTTP. Both paths read raw status without Mongoose defaults so an absent status cannot silently become a draft.

Verification after the multi-file change used Node 24.24.0, a disposable MongoDB 7.0.14 replica set and temporary Chromium 158. All 299 backend tests and 58 frontend tests passed, along with lint, production build and preview isolation. The 25 browser fixture tests cover the submission payload, legacy reviews, incomplete downloads, retry and layouts. The database-backed browser test passed in both sign-in modes, including a host reload, source selection and execution of an additional JavaScript file. A repeat run caught the review switching back to HTML when polling replaced a temporary live ID. The dialog now keeps a stable key through draft refreshes and both sign-in modes verify the preview across a poll.

## Earlier follow-up verification on 22 December 2026

Starting from draft PR #1 at `8c3b1128`, the host monitor now requires an explicit `Submitted` status for grading, rankings and grade statistics. A score or evaluation flag alone cannot establish finalization. Hosts can still inspect records with missing or unrecognized statuses under **Status unknown**. No stored records changed.

- Node 24.24.0, MongoDB 7.0.14, Chromium 158.0.8127.0. The MongoDB 8.0.12 binary failed its CPU detection check in this environment. MongoDB 7 ran with Unix sockets and diagnostic collection disabled. Chromium used a temporary executable override. No lockfile or launch configuration changes were retained.
- Backend passed 295/295 with zero skips, including the MongoDB integration suites. Frontend passed 56/56, lint and the production build.
- All 24 Chromium fixture tests passed, including the read-only legacy record case and viewport checks from 320 to 1440 pixels. The counts-only query below was tested on synthetic records.
- Both legacy bearer and session cookie browser workflows passed against the real local backend and a disposable replica set. The test now waits for the exact connected state and a new socket, then reloads the host monitor after finalization and checks the offline edit in the grading dialog. Both synthetic browser databases were dropped.
- These results supersede the database failures recorded below. They do not diagnose startup on a separate Windows installation or validate a hosted database.

To repeat the integration checks, use a fresh disposable single-node replica set with a writable primary at `127.0.0.1:27018` named `rs0`. Use installed project dependencies and a Playwright-compatible Chromium. From `Backend/unified` in a POSIX shell with ports 5000, 5173 and 4174 free, run

```sh
NODE_ENV=test CODECLASH_INTEGRATION_MONGO_URI='mongodb://127.0.0.1:27018/?replicaSet=rs0' node --test
node scripts/run-phase3b4-browser.mjs
```

## Initial audit evidence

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

The Socket.IO fixture imports the already-pinned backend Socket.IO dependency. It is a transport-level regression, not a database or backend authorization test. Unacknowledged updates are best effort, may be rejected by server room/deadline checks, and cannot guarantee recovery after page reload or a lost browser tab. Final HTTP submission remains authoritative.

Before merging, review existing legacy submission statuses with authorized read-only access. No live data was accessed. This aggregation reports counts only and keeps unknown values out of the output.

```js
db.submissions.aggregate([
  { $group: {
    _id: {
      status: { $cond: [{ $in: ["$status", ["Draft", "Submitted"]] }, "$status", "Unknown"] },
      evaluated: { $eq: [{ $ifNull: ["$evaluated", false] }, true] }
    },
    count: { $sum: 1 }
  } }
])
```

Before release, the hosting gates in [DEPLOYMENT.md](../../DEPLOYMENT.md) and the [previous release report](FINAL_RELEASE_READINESS_REPORT.md) remain required: hosted OAuth/Cloudinary, HTTPS/reverse proxy/CSP, isolated runner, Atlas capacity, encrypted backup and restore, cross-browser and manual assistive-technology review. No production-ready claim is made.
