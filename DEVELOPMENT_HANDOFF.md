# CodeClash-Personal Development Handoff

Start with [V2 progress](docs/ui-redesign/MASTER_PROGRESS.md) and the [release report](docs/ui-redesign/FINAL_RELEASE_READINESS_REPORT.md). The earlier next-task instructions and counts below are historical. The development branch awaits review.

## Repository

- Branch: `release/core-production`
- Architecture: React 19 + Vite frontend in `linking/CodeClash`; Node.js/Express/Mongoose/Socket.IO backend in `Backend/unified`.
- This checkpoint is a development handoff, not a production release.

## Completed

- Phase 3B.1 and 3B.2 session/security work remains preserved.
- Phase 3B.3 mutually exclusive bearer and cookie-session Socket.IO authentication was implemented.
- Socket.IO origin validation, room authorization, session revalidation, revocation, expiry, and bounded registry cleanup are implemented.
- Runtime feature configuration exposes authentication mode without exposing secrets.
- Real MongoDB and Socket.IO integration coverage was added.
- Private upload assets were removed from Git tracking.
- **Phase 3B.4 security hardening implementation committed:**
  - HTTP security headers (helmet), exact-origin checks, proxy trust (`trust proxy`).
  - Bounded rate limiting (IP + authenticated) with Redis-backed and memory fallbacks.
  - Request validation middleware (body size, content-type, field allowlists).
  - Account authorization utilities and route-level guards.
  - Safer error handling with safe error serialization (no stack traces in production).
  - Image upload verification (magic bytes, MIME, dimensions, size limits).
  - Socket.IO session registry with participant-ID mapping correction for host/monitor.
  - Frontend: CSP meta tag, API proxy config, secure cookie handling, preview behavior.

## Phase 3B.4 Status

**Phase 3B.4 implementation is committed at this checkpoint.** Final verification is recorded below. At that earlier checkpoint, closure remained blocked by production CSP/preview isolation; subsequent cleanup and infrastructure findings are recorded in the dated updates below.

Completed implementation:
- 8 new security middleware modules: `inputValidation.js`, `rateLimit.js`, `requestSecurity.js`, `safeErrors.js`, `upload.js` (enhanced), `account.js`, plus existing `auth.js`, `csrf.js`, `oauth.js`, `sessionCookies.js`, `sessionService.js`.
- 9 new test suites: `authorization.test.js`, `config.test.js`, `httpLogoutSocketIntegration.test.js`, `httpSecurity.test.js`, `inputValidation.test.js`, `jwt.test.js`, `rateLimit.test.js`, `rateLimitMongoIntegration.test.js`, `requestSecurity.test.js`, `socketSessionRegistry.test.js`, `socketioSecurity.test.js` (enhanced), `socketSessionDatabaseIntegration.test.js`, `upload.test.js`.
- HTTP_SECURITY.md documentation added.
- Frontend: vite.config.js CSP/proxy updates, component security updates (Host.jsx, Monitor.jsx, LeaderboardHost.jsx, Compiler.jsx, ProfileSettings.jsx, Login.jsx, Signup.jsx, PromptPage.jsx, ContactUs.jsx, Leaderboard.jsx).
- Environment example file updated with new security flags.

Verification status:
- **Backend unit tests:** PASS — latest full run 269 passed, 0 failed, 0 skipped.
- **Frontend Node tests:** PASS — 28 passed, 0 failed, 0 skipped.
- **Frontend build/lint:** PASS.
- **Dependency audits:** PASS — final backend/frontend complete and production-only trees have zero findings.
- **MongoDB integration tests:** PASS — final isolated replica-set integrations passed.
- **Browser automation:** Incomplete — login page renders, but authenticated flows, host/participant realtime, cookie logout, and revoked-session rejection remain UNVERIFIED.
- **CSP/deployment review:** Code/config reviewed; production host enforcement and executable-preview origin isolation remain pending.

Do not treat the implementation as production-ready until the full regression suite, isolated MongoDB integrations, audits, browser checks, and final worktree review have passed.

## Current Safeguards

- `HTTP_SESSION_AUTH_ENABLED=false`
- `PRODUCT_ARENA_ENABLED=false`
- Production cookie authentication remains rejected.
- Do not enable cookie authentication or Product Arena without the later approved phase.

## Baseline Results (Before Phase 3B.4)

- Backend: 240 passed, 0 failed, 0 cancelled, 0 skipped.
- Frontend Node tests: 27 passed, 0 failed.
- Frontend build: passed.
- Frontend lint: passed.
- Backend and frontend production/full audits: zero vulnerabilities.
- Disposable MongoDB migration/session integration: passed.
- Real Socket.IO MongoDB integration: passed.
- `git diff --check`: passed.

These are the previous validated baseline results, not verification of the Phase 3B.4 changes.

## Browser Status

An earlier validation attempt showed a blank React root. Later Playwright E2E coverage verified actual bearer and test-only cookie flows; see the latest verification update for scenarios and remaining deployment-host checks.

## Phase 3B.4 Closure-Audit Corrections Applied

- **Host/Monitor participant-ID mapping:** Fixed socket session registry to correctly map host and monitor participant IDs to socket IDs, resolving authorization mismatches in challenge rooms.
- **Socket.IO session registry bounds:** Added TTL-based cleanup and maximum registry size limits.
- **Rate limit memory fallback:** Added bounded in-memory store when Redis unavailable, with cleanup intervals.
- **Request validation:** Added content-type enforcement and field allowlists for all mutating endpoints.
- **Upload verification:** Enhanced magic-byte checks, dimension limits, and strict MIME allowlist.
- **Safe errors:** Implemented production-safe error serialization removing stack traces and internal details.
- **Environment configuration:** Added `TRUST_PROXY`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`, `UPLOAD_MAX_SIZE`, `UPLOAD_ALLOWED_MIMES` to `.env.example`.

## Original Unfinished Work Snapshot (superseded by final results below)

| Task | Status |
|------|--------|
| Backend unit/route tests (Phase 3B.4) | **PENDING** — not fully executed |
| Frontend Node tests | **PENDING** — not fully executed |
| Frontend production build | **PENDING** — not verified |
| Frontend lint | **PENDING** — not verified |
| Backend production/full dependency audit | **PENDING** — not re-run |
| Frontend production/full dependency audit | **PENDING** — not re-run |
| Disposable MongoDB integration (new middleware) | **PENDING** — not exercised |
| HTTP logout + Socket.IO disconnection (replica set) | **PENDING** — not exercised |
| Browser login/registration | **PENDING** — login page renders only |
| Browser API proxy + runtime flags | **PENDING** — not verified |
| Browser challenge flows + realtime host/participant | **PENDING** — not verified |
| Browser cookie logout automation | **PENDING** — not implemented |
| Browser revoked-session rejection | **PENDING** — not verified |
| CSP/deployment limitations review | **PENDING** |
| Trusted proxy settings review | **PENDING** |
| Rate-limit assumptions review | **PENDING** |
| Socket.IO revalidation interval review | **PENDING** |
| Cleanup temporary processes/databases | **PARTIAL** — this checkpoint saves state |
| Phase 3B.5 | **BLOCKED** — do not begin without approval |

## Laptop Setup

Requirements:

- Node.js 22.14.0
- MongoDB 8.2 for disposable integration testing
- Windows PowerShell

Clone and install:

```powershell
git clone https://github.com/tagore189/CodeClash-Personal.git
cd CodeClash-Personal
git switch release/core-production
npm ci
Set-Location Backend/unified
npm ci
Set-Location ../../linking/CodeClash
npm ci
Set-Location ../..
```

## Environment Variables

Use names only; never place values in source control:

- `NODE_ENV`
- `PORT`
- `MONGO_URI`
- `JWT_SECRET`
- `CORS_ORIGINS`
- `HTTP_SESSION_AUTH_ENABLED`
- `SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT`
- `SESSION_TTL_SECONDS`
- `PRODUCT_ARENA_ENABLED`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_REDIRECT_URI`
- `CODECLASH_INTEGRATION_MONGO_URI`
- `CODECLASH_SESSION_INTEGRATION_MONGO_URI`
- `TRUST_PROXY`
- `RATE_LIMIT_WINDOW_MS`
- `RATE_LIMIT_MAX_REQUESTS`
- `UPLOAD_MAX_SIZE`
- `UPLOAD_ALLOWED_MIMES`

## Start Services

Backend:

```powershell
Set-Location Backend/unified
$env:NODE_ENV="development"
npm start
```

Frontend:

```powershell
Set-Location linking/CodeClash
& '.\node_modules\.bin\vite.cmd' --host 127.0.0.1 --port 5173 --strictPort
```

Use one consistent hostname: `127.0.0.1` or `localhost`, not both.

## Tests

Backend:

```powershell
Set-Location Backend/unified
$env:NODE_ENV="test"
npm test
```

Frontend:

```powershell
Set-Location linking/CodeClash
$files = Get-ChildItem -Path test -Filter '*.test.js' -File | ForEach-Object { $_.FullName }
& node --test $files
npm run build
npm run lint
```

## Disposable MongoDB

Run integration testing only with loopback MongoDB on port `27018`, replica set `rs0`, and isolated synthetic databases.

Required target:

```text
mongodb://127.0.0.1:27018/?replicaSet=rs0&directConnection=true
```

Never use port `27017`, MongoDB Atlas, or a production database. Stop only the disposable process and remove its verified temporary data directory.

## Exact Next Task

Browser validation and full automated verification are complete. The temp-directory cleanup mentioned in this earlier handoff snapshot has since been verified complete by the user. Remaining infrastructure blockers are recorded in the latest dated update; do not start Phase 3B.5 or deploy beforehand.

## Phase 3B.4 Release Verification — 2026-12-18

### Repository checkpoint

- Verified branch: `release/core-production`.
- Verified local HEAD and `origin/release/core-production`: `b834ec8fdffbff27f1219d176967cd37a0a852b9` before this verification.
- Initial worktree was clean. Verification produced the package manifest/lockfile and handoff updates listed below; no commit or push was made.
- `Backend/unified/HTTP_SECURITY.md` was read in full. Its documented deployment caveats remain applicable.

### Commands and results

Run from `Backend/unified`:

```powershell
$env:NODE_ENV="test"
$env:PRODUCT_ARENA_ENABLED="false"
$env:CODECLASH_INTEGRATION_MONGO_URI="mongodb://127.0.0.1:27018/?replicaSet=rs0"
$env:CODECLASH_SESSION_INTEGRATION_MONGO_URI="mongodb://127.0.0.1:27018/?replicaSet=rs0"
npm test
npm audit
npm audit --omit=dev
```

Latest complete backend run: **269 passed, 0 failed, 0 skipped**. It included isolated real MongoDB migration, session lifecycle, HTTP logout/socket invalidation, Socket.IO database authentication, and MongoDB rate-limit integration tests. An earlier post-dependency-change run had one intermittent failure; the immediately following full rerun passed all 269 tests. The initial run without MongoDB failed five integration tests because port 27018 was not yet running; those were rerun successfully against the disposable replica set.

Run from `linking/CodeClash`:

```powershell
$files = Get-ChildItem -Path test -Filter '*.test.js' -File | ForEach-Object { $_.FullName }
node --test $files
npm run build
npm run lint
npm audit
npm audit --omit=dev
```

Results: **28 frontend tests passed, 0 failed, 0 skipped**; production build passed (1792 modules transformed); ESLint passed. Frontend full-tree and production-only audits each reported zero vulnerabilities.

Backend full-tree and production-only audits initially found one moderate advisory: `semver@7.7.2` ReDoS (GHSA-rfgr-cjwv-66j6), reachable through `jsonwebtoken`. Added a backend override for `semver@7.8.6` and refreshed the lockfile. Following that change, both backend audit scopes reported zero vulnerabilities. No force audit fix was used.

### MongoDB and process cleanup

- Used a disposable MongoDB 8.2 process bound to `127.0.0.1:27018`, replica set `rs0`, with a dedicated temporary data directory and synthetic test databases.
- The existing MongoDB Windows service on port 27017 was left running and untouched.
- The previous verification's temporary directory was subsequently confirmed removed by the user (`Test-Path` false); port 27018 had no listener and the existing port 27017 instance remained listening. That cleanup requirement is resolved and was not repeated.

### Browser validation

This interim section predates Playwright setup. Actual bearer and test-only cookie browser scenarios were executed in the latest verification update below.

### Security review and remaining blockers

- Tests cover authorization/ownership isolation, input allowlists and bounds, request origin/CORS, safe error responses, upload signature and size restrictions, rate limiting, session expiry/revocation, and Socket.IO revalidation. No additional confirmed application defect was found in this verification.
- Dependency audit finding: the moderate `semver` advisory was fixed and the final audits are clean.
- Production deployment remains blocked until the production host is selected and its enforced CSP and executable-preview origin isolation are configured and tested. Vite's report-only CSP is not a production policy.
- `TRUSTED_PROXY_CIDRS` must be set to the actual narrow proxy networks for deployments behind a proxy. Tune documented rate limits against measured deployment traffic.
- Production cookie-session authentication remains disabled/rejected by configuration. The browser cookie-auth flow is not approved or verified for production.
- Bearer and test-only cookie browser validation completed in the latest update. No production deployment is approved by this report.

### Changed files and verdict

- `Backend/unified/package.json` — pin patched transitive `semver` version.
- `Backend/unified/package-lock.json` — resolved patched `semver`.
- `DEVELOPMENT_HANDOFF.md` — this verification record.

**Interim verdict before the latest Playwright work: BLOCKED.** See the update below for completed browser work, the intermittent-test investigation, and current cleanup/deployment blockers.

(End of interim verification section)

## Latest Phase 3B.4 Verification Update — 2026-12-18

### Playwright and actual browser validation

- Installed frontend dev dependency `@playwright/test` 1.66.1 and Chromium 1260; added `playwright.config.js`, `e2e/phase3b4.spec.js`, and `npm run test:e2e`.
- The Playwright browser cache is under `%LOCALAPPDATA%\ms-playwright`; installed browser binaries are retained for future verification.
- Ran against a new isolated MongoDB database with `NODE_ENV=test` and `PRODUCT_ARENA_ENABLED=false`. Playwright, Vite, and backend services were tracked as exec sessions/process IDs and stopped after the runs.
- **Legacy bearer browser run: PASS.** Invalid credential rejection, host login, API proxy/runtime flags, host challenge creation, participant registration/login and refresh, challenge join, Socket.IO code update received by the host, offline/online reconnect, submission, host grading, leaderboard update, unauthorized challenge mutation rejection, logout, and post-logout auth rejection were exercised.
- **Prepared cookie browser run: PASS.** The same flow passed with test-only `HTTP_SESSION_AUTH_ENABLED=true`. Verified no JWT in local storage, `HttpOnly; Secure; SameSite=Lax` session cookie attributes, cookie-authenticated requests, refresh/reconnect, logout, and rejection of the previously issued cookie after session revocation.
- Cookie-mode results apply only to the explicitly isolated `NODE_ENV=test` environment. Production configuration still rejects cookie authentication.

### Intermittent backend test investigation

- Three complete backend runs before the correction produced two passes and one reproduction: 268 passed, 1 failed in `socketSessionDatabaseIntegration.test.js`, reporting `socketA was not invalidated after revocation`.
- Root cause was a test race: its 40 ms revalidation interval could emit `session-invalid` and unregister the socket after database revocation but before the test installed its listener and invoked the explicit registry disconnect.
- The test now uses a 10 s revalidation interval for that explicit-disconnect case, installs the listener before revocation, and asserts that exactly one socket was disconnected from the registry.
- The targeted MongoDB integration test passed five consecutive runs after the correction. The final full backend run passed **269/269, 0 skipped**.

### Final regression and production security verification

- Frontend Node tests: **28 passed, 0 failed, 0 skipped**.
- Production build: **passed**, 1792 modules transformed.
- ESLint: **passed** after explicitly importing Node's `process` in the Playwright spec.
- Backend and frontend audits, both complete and production-only: **zero vulnerabilities** in all four scopes. The backend `semver@7.7.2` moderate ReDoS advisory was fixed by pinning `7.8.6`.
- Production configuration checks passed for MongoDB-backed rate-limit selection, exact HTTPS CORS, production cookie-auth rejection, narrow proxy CIDRs, secure `__Host-` cookie attributes, and rejection of wildcard CORS/broad proxy networks.
- A production-configured HTTP smoke passed for HSTS through an explicitly trusted test proxy, Helmet headers, exact-origin CORS/preflight, safe 404 output, and request-ID errors. The production hosting provider is not selected, so its response headers and preview isolation cannot yet be exercised.
- `Backend/unified/.env` is ignored and not tracked by Git. Frontend source contains no references to backend secret variable names.
- `HTTP_SECURITY.md` remains applicable: Vite serves report-only CSP, not a production policy. The production host must enforce an appropriate CSP and isolate executable user previews on a separate origin. Configure proxy CIDRs and tune rate limits from actual deployment facts/traffic.

### Cleanup and current verdict

- Previous temporary-directory cleanup: **RESOLVED** by the user's manual verification; it was not touched again. The previous 27018 process was absent and the existing MongoDB service on 27017 remained listening.
- This verification created an isolated MongoDB data directory at `%TEMP%\codeclash-p3b4-e2e-mongo-7cb12f5e19844ff3bcb28d77e4c598e6` and started process ID `9384` on port 27018. The process was stopped. Subsequent user verification confirmed the directory was removed and port 27018 had no listener; this cleanup is resolved.
- Vite and both backend test-server exec sessions were stopped. The existing port 27017 MongoDB service was left running.
- Files changed/added: `Backend/unified/package.json`, `Backend/unified/package-lock.json`, `Backend/unified/test/socketSessionDatabaseIntegration.test.js`, `linking/CodeClash/package.json`, `linking/CodeClash/package-lock.json`, `linking/CodeClash/.gitignore`, `linking/CodeClash/playwright.config.js`, `linking/CodeClash/e2e/phase3b4.spec.js`, and `DEVELOPMENT_HANDOFF.md`. Playwright diagnostic output remains in ignored `linking/CodeClash/test-results/` for review. No commit or push was made.

**Phase 3B.4 closure verdict at this update: BLOCKED.** Automated suites, browser flows, and dependency audits passed. The user subsequently resolved the temporary-directory cleanup. Production CSP/preview isolation and other deployment blockers remain as detailed in the later infrastructure update. Do not deploy or start Phase 3B.5 without approval.

(End of file)

## Phase 3B.4 Production Infrastructure Preparation — 2026-12-18

### Repository and cleanup state

- Branch remains `release/core-production`; baseline HEAD and `origin/release/core-production` are both `b834ec8fdffbff27f1219d176967cd37a0a852b9` before this preparation. Existing uncommitted Playwright, dependency, flaky-test, and handoff changes were preserved. No commit or push was made.
- The user's manual verification resolves the previous temporary MongoDB cleanup requirement. Port 27018 had no listener in the local check. The later known test-data path `%LOCALAPPDATA%\Temp\codeclash-p3b4-e2e-mongo-7cb12f5e19844ff3bcb28d77e4c598e6` also returned `Test-Path False`; no deletion was attempted. The existing MongoDB instance on port 27017 was not used or changed.
- No tracked environment file or tracked secret-named file was found; `Backend/unified/.env.example` is the only tracked environment file. No secret values were printed.

### Local deployment preparation

- Added `render.yaml` for a manual-only Render Free web service on `release/core-production`, Node 22.14.0, repo-relative dependency/build commands, `npm start --prefix Backend/unified`, and `/healthz`. The Blueprint sets `HTTP_SESSION_AUTH_ENABLED=false`, `PRODUCT_ARENA_ENABLED=false`, and declares database/JWT values as dashboard-only secrets. Current Render schema and Node-version documentation were reviewed.
- Added `.node-version` pinned to 22.14.0.
- Express now serves the built Vite `dist` directory if present, uses `index.html` for non-API GET route refreshes, keeps API/Socket.IO/upload paths out of SPA fallback, and provides a non-sensitive `/healthz`. The production server binds to `0.0.0.0` and the configured `PORT`. Development Vite proxy behavior is unchanged.
- Removed two hard-coded `http://localhost:5000` challenge-image references so they resolve same-origin.
- Added `DEPLOYMENT.md` and `load-test/README.md`. No load test or cloud deployment was performed.

### Readiness findings and blockers

- **CSP/previews:** Not implemented or claimed. `Compiler.jsx` and `Monitor.jsx` run participant HTML/JavaScript in sandboxed `srcDoc` iframes. This preview is integral to challenge work, so the instruction to stop rather than silently remove core functionality applies. A separate preview origin and a main-app enforced CSP are required before deployment; this blocks Phase 3B.4 closure.
- **Proxy:** Render's user-facing documentation does not supply a stable narrow ingress CIDR list for the app's `TRUSTED_PROXY_CIDRS` policy. Do not use outbound database allowlist ranges for inbound proxy trust. Without a verified safe forwarding model, real-client rate limiting and conditional HSTS are not demonstrated on Render. This blocks deployment.
- **Persistence:** Profile and challenge images are written to local `Backend/unified/uploads/images`. Render Free loses local files on restarts/redeploys/idle sleep. No upload path was disabled. Durable storage or explicit approval to disable/migrate those user-data features is required.
- **Atlas:** MongoDB transactions are supported in principle because Atlas Free is a replica set. Atlas Free currently limits clusters to 500 connections, 100 operations/second, 0.5 GB data+indexes and 10 GB in/out per rolling week. MongoDB-backed per-request rate limits make the effective operation capacity a load-test concern. Backup/restore ownership and retention must be approved before real user data.
- Production cookie authentication remains disabled/rejected; bearer authentication is retained. Product Arena remains disabled.

### Verification and verdict

- Existing evidence remains: backend 269/269, frontend 28/28, Playwright bearer and test-only cookie E2E flows pass, build/lint pass, and four dependency audit scopes report zero findings. The isolated MongoDB integration evidence uses port 27018 only; production databases were not accessed.
- Final local regression after the static-server change: backend **270 passed, 0 failed, 0 skipped**; frontend **28 passed, 0 failed, 0 skipped**; Vite build passed (1792 modules); ESLint passed; backend/frontend full and production-only audits each reported zero vulnerabilities. The new production-configured same-origin HTTP integration test verifies root/deep-route HTML, `/healthz`, API 404 JSON, exact CORS, baseline Helmet headers, and HSTS through an explicitly trusted loopback test proxy. An earlier backend run had one failure because a legacy test expected JSON at `/`; the test was updated for the new SPA root and the final full run passed. The target test was rerun after extending it with the HTTPS/CORS assertions and passed 3/3.
- The earlier actual Playwright bearer and test-only cookie E2E suite remains the browser evidence. This infrastructure pass did not rerun the full Playwright scenario: automatic command review rejected a compound command used to start its background servers. The review was not bypassed. Host-specific CSP, trusted proxy, and HSTS behavior remain unverified by design.
- A fresh isolated MongoDB 8.2 replica set (PID 1180) was started on loopback port 27018 using `%TEMP%\codeclash-infra-mongo-6e5e38e4bf564f45a0f06db1288e9401` and stopped after the integration suite. The user subsequently confirmed this directory was removed; the latest local `Test-Path` also returned false, and port 27018 has no listener. The temporary logs still exist: `%TEMP%\codeclash-infra-mongod-17a5b07a95154ad1a94b85390257203d.log` (1,851,969 bytes) and `%TEMP%\codeclash-infra-mongod-17a5b07a95154ad1a94b85390257203d.log.err` (0 bytes). The earlier user-verified directory was not accessed. The original port 27017 MongoDB service remains listening on `127.0.0.1:27017` and was not changed.
- No account, Atlas resource, Render service, deployment, Cloudflare preview origin, commit, or push was created. Phase 3B.5 and Product Arena were not started/enabled.

**Current verdict: BLOCKED** pending separate-origin preview/CSP, verified Render proxy handling, upload persistence decision, and representative Atlas/load/backup readiness.

## Phase 3B.4 Architectural Blocker Resolution — implementation update — 2026-12-18

This section supersedes earlier statements above that the preview isolation, enforced CSP, and durable image-storage implementation had not started. It records local implementation and synthetic verification only. The checkpoint remains `4603f10ef54bffe3ea9e3a5e614d87f32997ab6b`; all changes in this section are uncommitted and local.

### Stage progress

| Stage | Local implementation | Verification / external status |
| --- | --- | --- |
| Separate-origin executable preview | `preview-runner/` static build, independent runner origin, exact parent-origin message checks, random channel ID, size bound, opaque sandbox, and nested participant sandbox; Compiler and Monitor now use `ExecutablePreview`. | Real React component tested in Chromium with Vite and runner on separate loopback origins. DOM/storage, network, top-navigation, and popup attack checks passed. Production origin is not hosted. |
| Enforced production CSP | Express enforces `Content-Security-Policy` in production. Scripts are self-only; `frame-src` is the configured exact runner origin; no inline script allowance. `X-Frame-Options` is disabled so the explicitly allowed runner can be framed; CSP `frame-ancestors 'none'` protects the main app. | Production middleware checks pass in backend tests. Hosted headers and OAuth/application flows on the final Render origin remain unverified. |
| Persistent image storage | Production requires Cloudinary. Signed server-side upload/delete adapter, provider IDs on profile/challenge records, profile and challenge replacement/deletion cleanup, 5 MiB upload bound, raster signature and dimension checks. Local disk storage remains development/test only. | Cloudinary calls tested with mocks; no Cloudinary account or credentials used, and no live upload performed. |
| Image migration | `npm run migrate:images` is dry-run by default and only accepts credential-free loopback MongoDB on 27018 with a `codeclash_synthetic*` or `codeclash_test*` database. Execute requires test/development mode and `IMAGE_MIGRATION_APPROVED=true`; old files are retained. | Pure migration planning and failure cleanup tests pass. No migration was executed. |
| Proxy and rate-limit readiness | Production still requires the shared MongoDB rate-limit store and supports literal narrow `TRUSTED_PROXY_CIDRS`. Existing forwarded-IP/HSTS tests remain. | No Render proxy CIDRs were guessed; actual forwarding/HSTS behavior and limit tuning need hosted staging evidence. |
| Backup/restore rehearsal | `load-test/backup_restore.ps1` provides plan/backup/restore flows using `mongodump`, `mongorestore`, and `age`; it refuses non-loopback, non-27018, or non-synthetic/test databases and requires archive paths outside the repository. Restore targets a separate synthetic database. | **Rehearsed and verified** against an isolated disposable MongoDB 8.2 replica set on `127.0.0.1:27018` (`rs0`) with synthetic data (3 users, 2 challenges, 5 submissions, 3 grades, 2 images + indexes). All 15 documents restored into a separate `codeclash_restore_*` DB with 0 failures; collection counts, document IDs, full content, grade→submission relationships, and indexes (`users.email_1` unique; `submissions.challengeId_1_participantId_1`, `participantId_1_submittedAt_-1`) matched. Durations ~0.18s/0.32s (direct tools) and ~0.37s/4.23s (script). All 6 input/destructive safeguards rejected as expected. Defect fixed: native stderr under `$ErrorActionPreference='Stop'` aborted `mongodump` via `NativeCommandError`; script now isolates native commands and checks exit codes. **Remaining blocker:** `age` is not installed, so real `age`-encrypted backup/restore is unverified (a non-functional stand-in exercised control flow only). |
| Load scripts | `load-test/http.js` covers seeded host/participant login, challenge creation/access, Socket.IO join/code draft/reconnect, submission, grading, and leaderboard. `load-test/socketio.js` covers authenticated Socket.IO reconnect and code updates. Runs are bounded to 1–300 seconds and 1–200 VUs; non-loopback targets require `LOAD_TEST_APPROVED=true`. | k6 is not installed; scripts were syntax-checked but no load run was performed. |
| Regression and security verification | Production frontend build, preview-runner static build, backend test suite, production CSP Chromium enforcement, preview isolation Chromium test, plus bearer and test-only cookie Playwright flows. | Backend: **275 passed, 0 failed, 0 skipped** with isolated MongoDB 8.2 replica set on `127.0.0.1:27018`. Frontend production build and ESLint passed. Real React preview component and production CSP enforcement passed in Chromium on separate loopback origins. Full bearer/cookie result is recorded below after completion. |

### Required configuration

Production requires `EXECUTABLE_PREVIEW_ORIGIN=https://<separate-preview-host>`, `IMAGE_STORAGE_PROVIDER=cloudinary`, and server-only `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. Build the runner with `PREVIEW_PARENT_ORIGIN` set to the exact application origin and publish its `dist/` directory only after the hosting origin is approved. Uploads are transformed to a 1,600-pixel maximum and strip image profiles. Current challenge routes are public, so challenge image delivery URLs are public; do not use this path for private challenge content. Do not expose Cloudinary secrets to the frontend. `PRODUCT_ARENA_ENABLED` remains `false`.

Atlas Free M0 does not support `mongodump --oplog` or `mongorestore --oplogReplay`; quiesce application writes for a consistent database-scoped dump and rehearse restore into a separate database. Optional M0 snapshot backups currently require a billed subscription and are outside the zero-cost target. MongoDB archives do not include Cloudinary image bytes.

### Backup/restore rehearsal — 2026-12-18

`load-test/backup_restore.ps1` was resumed from Step 1 (mongodump/mongorestore 100.20.1 verified; absolute paths `C:\Program Files\MongoDB\Tools\100\bin`). A disposable MongoDB 8.2.5 replica set (`rs0`) was started on `127.0.0.1:27018` (PID 22028, data dir `%TEMP%\cc-mongo-27018`) with synthetic data created directly via `mongosh`: 3 users, 2 challenges, 5 submissions, 3 grades, 2 image-metadata docs, plus indexes (`users.email_1` unique, `submissions.challengeId_1_participantId_1`, `submissions.participantId_1_submittedAt_-1`). Port 27018 was verified free first; the production instance on 27017 was never accessed, stopped, dumped, or restored.

Results:
- Backup (direct `mongodump --gzip`): exit 0, ~0.18s, archive 1,313 bytes, SHA256 `17458B49…89210`, all 5 collections dumped.
- Restore (direct `mongorestore` into `codeclash_restore_check`): exit 0, ~0.32s, 15/15 documents, 0 failures, indexes restored.
- Integrity: collection counts and document IDs MATCH for all 5 collections; full submission documents (incl. `challengeId`/`participantId` relationships), grade→submission linkage, users/challenges/image metadata, and all three index sets MATCH.
- Via the script (backup→restore): ~0.37s / ~4.23s; restored 5 collections and full content/IDs MATCH.
- Safeguards (all rejected as intended): restore-to-source DB, restore-to-existing target, port-27017 URI, non-synthetic source name, in-repo archive path, and backup without `AgeRecipient`.
- Defect fixed: `backup_restore.ps1` aborted `mongodump` with `NativeCommandError` because mongodump writes progress to stderr while `$ErrorActionPreference='Stop'`; native commands are now wrapped with `Continue` and exit codes checked (backup and restore both completed).
- Timing measured; archive scope confirmed (all 5 collections).

Remaining blocker: `age` is not installed in this environment and the task prohibits installing software. A non-functional stand-in was used only to exercise the script's control flow; **real `age`-encrypted backup/restore is unverified**. This is a separate production blocker from Phase 3B.4's preview/CSP/proxy/upload items.

### Verification process and cleanup

- Test MongoDB process PID **25708** used port 27018 and fresh data directory `%TEMP%\codeclash-stage1-mongo-e779980ddc6745fc9ed55d2923c7add9`; it was created solely for the full test suite. Final stop and removal status is recorded after the test process shutdown below.
- The previous user-verified temporary MongoDB directory was not accessed or deleted again. The existing MongoDB on port 27017 was not used or stopped.
- The React preview browser test started Vite PID **10628** and closed it during test cleanup. The full bearer/cookie Playwright result is recorded below after completion. Chromium and ephemeral HTTP origins are closed after each test.
- No cloud account, hosted service, real user data, production database, commit, push, deployment, Phase 3B.5 work, or Product Arena enablement occurred.

### Closure status

The architectural implementations are present locally, but **Phase 3B.4 remains BLOCKED** pending an approved and hosted preview origin, real production Cloudinary configuration and staging upload verification, observed Render proxy forwarding/HSTS behavior, and approved synthetic hosted backup/load verification. The master prompt authorized implementation; it did not authorize provider account creation or deployment. Preserve AI Product Arena as disabled.

## Cloudinary route-level verification update — 2026-12-18

- Added mocked route-handler tests for profile avatar and challenge image upload, replacement, and deletion; authentication and ownership boundaries; upload/persistence/provider failures; cleanup after failed persistence; validation; production Cloudinary credential requirements; and concurrent replacement behavior. No live Cloudinary credentials or service were used.
- Added authenticated `DELETE /profile/avatar` and host-owned `DELETE /challenges/:id/image` operations, since neither image-only deletion route existed. Profile replacement now uses an asset-ID compare-and-set update; concurrent profile replacement returns 409 and cleans its losing asset. Challenge replacement compare-and-set conflicts return 409 and clean the losing upload.
- Scoped verification: **66 tests passed, 0 failed, 0 skipped** across `imageRoutes.test.js`, `imageStorage.test.js`, `upload.test.js`, `imageMigration.test.js`, `config.test.js`, and `authorization.test.js`. Tests used mocked Cloudinary fetch responses and temporary synthetic image files only. No MongoDB process or background service was started.
- No frontend unit-test files or unit-test script are present in `linking/CodeClash`; frontend unit tests were therefore not available to run. No frontend files changed.
- Private challenge images are **unsupported**: the legacy challenge schema and public challenge endpoints have no private-image access model, and Cloudinary delivery URLs are public. Do not store private challenge assets through these routes.
- Latest user cleanup confirmation: the previous disposable MongoDB directory returns `Test-Path False`; port 27018 had no listener before removal; the original MongoDB on `127.0.0.1:27017` remains running. This prior cleanup requirement is resolved. It was not repeated. No disposable MongoDB was created during this scoped verification.
- Phase 3B.4 remains **BLOCKED** on hosted Cloudinary configuration/staging verification and the previously listed production infrastructure blockers. No commit, push, deployment, Phase 3B.5 work, or Product Arena enablement occurred.

### Encrypted backup verification — 2026-12-18 (latest)

This entry supersedes the earlier statement above that `age` was unavailable. `age`/`age-keygen` 1.4.0 and MongoDB Database Tools 100.20.1 were verified by absolute executable path. `load-test/backup_restore.ps1` completed a real encrypted backup (579 ms; 2,406-byte archive) and correct-key restore (2,402 ms) against a fresh standalone disposable MongoDB bound only to `127.0.0.1:27018`. The archive had the age encryption header and contained no readable synthetic marker. The restore reproduced all 6 documents across `users` (2), `challenges` (1), `submissions` (2), and `grades` (1); every document and index definition matched, including the unique email index and submission relationship indexes.

Wrong-key decryption and a last-byte-corrupted archive both failed with `age decryption failed`; neither created collections in its target database. Plaintext temp directories were absent after backup success, wrong-key failure, corrupt-archive failure, and successful restore. Disposable keys and both archive files were created under an ACL-restricted task temp directory outside the repository; Git status confirmed none were tracked or staged. The disposable MongoDB process and task directory were stopped/removed.

Defects fixed in `backup_restore.ps1`: restore now requires an explicit `AgeIdentity` outside the repository and passes it to age; `mongorestore` runs only after successful decryption, preventing failed decryptions from reaching the target. Remaining production backup blockers are policy and operations: approve the encrypted storage destination, access controls, cadence, retention, accountable owner, and a live-like staging restore rehearsal before real user data. Atlas M0 dumps also require quiesced writes and do not include Cloudinary image bytes. Separate Phase 3B.4 hosting/provider blockers remain as recorded above.

### Local HTTP and Socket.IO load-testing smoke — 2026-12-18 (historical)

Inspected and ran `load-test/http.js` and `load-test/socketio.js` with k6 2.4.0 against synthetic-only services: disposable MongoDB replica set `rs0` on `127.0.0.1:27018` and local backend on `127.0.0.1:5101`. The backend confirmed `HTTP_SESSION_AUTH_ENABLED=false` and `PRODUCT_ARENA_ENABLED=false`; no Cloudinary credentials, hosted services, production data, or port 27017 were used. Each workload ran 20 seconds at 1, 5, and 10 VUs. All configured k6 thresholds passed; HTTP unexpected failure and application error rates were 0, and HTTP checks were 100% at all levels.

| HTTP VUs | Iterations | Requests | Requests/s | Avg ms | p50 ms | p95 ms | p99 ms | Expected 401/403 rejections |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 14 | 52 | 2.56 | 11.28 | 6.95 | 16.88 | 96.17 | 3 |
| 5 | 70 | 260 | 12.24 | 28.46 | 11.83 | 169.92 | 445.13 | 15 |
| 10 | 130 | 490 | 23.72 | 45.52 | 11.06 | 308.25 | 729.42 | 30 |

| Socket.IO participant VUs | Iterations | Connect attempts/s* | Avg handshake ms | p50 ms | p95 ms | p99 ms | Connect success | Reconnect success | Unauthorized room rejections | Draft updates sent |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 12 | 0.63 | 2.32 | 2.45 | 3.18 | 3.27 | 100% | 100% | 1 | 12 |
| 5 | 60 | 3.15 | 3.37 | 3.08 | 6.91 | 7.91 | 100% | 100% | 5 | 60 |
| 10 | 120 | 6.29 | 4.08 | 2.85 | 12.27 | 16.58 | 100% | 100% | 10 | 120 |

`*` Socket connection-attempt rate includes the one non-owner authorization probe per VU and repeated participant connections. The event handlers do not implement Socket.IO acknowledgement callbacks, so code-update acknowledgement and server-side event latency are unmeasured. The measured handshake latency is k6 `ws_connecting`.

Integrity audit: **16/16** HTTP-created challenges had one accepted submission each, all 16 were graded at score 90, and the leaderboard contained 16 graded records. Participant challenge creation and participant grading attempts received their expected authorization rejections (3 expected rejections per HTTP VU); no unauthorized challenge records or duplicate user/challenge pairs existed. Socket testing persisted **10/10** distinct participants' drafts with content associated to the matching participant. No test check failed. MongoDB operation counters and database error logs were not collected. Windows backend-process CPU deltas resolved to 0.0000 seconds at the sampler resolution, so CPU is unmeasured; sampled backend working set ranged from about 75 to 111 MiB.

Confirmed script defect fixed: k6's JavaScript runtime did not provide the standard `URL` global, causing both scripts to reject valid targets before running. They now validate exact HTTP(S) origins without `URL`, reject paths/credentials/invalid ports, and retain the loopback or explicit-approval requirement. `http.js` now checks missing-token and participant mutation boundaries and counts expected 401/403s separately. `socketio.js` now records connect/reconnect/update metrics and verifies the non-owner room rejection while speaking Engine.IO v4 / Socket.IO v5 over k6 WebSocket frames. The runbook was corrected to document the actual protocol and smoke results.

The successful pass used disposable backend PID **10992** on port **5101**, MongoDB PID **26928** on port **27018**, and k6 PIDs **13628/11764/3612** (HTTP 1/5/10 VUs) and **26072/23284/11992** (Socket.IO 1/5/10 VUs). Temp directory `%TEMP%\codeclash-load-smoke-3f559e4ea70f4907bc57c448ee886cc6` was removed. Ports 5101 and 27018 had no listener afterward; all disposable test data, logs, and temp files were removed. The existing MongoDB on port 27017 was not accessed. This historical run was followed by the controlled 15-VU local verification documented below. Hosted capacity and MongoDB/Render/Cloudinary production blockers remain as recorded above.

## Phase 3B.4 — Controlled 15-VU Local Load Verification — 2026-12-20

**Tested commit:** `6d284f77b50748eea87c155053560e91a5ad1125` on `release/core-production`, matching `origin/release/core-production`.

**Verdict:** **PASS** for the controlled local 15-VU functional and HTTP p95 criteria. Hosted readiness remains **BLOCKED / UNPROVEN**: local HTTP workflow MongoDB operation rates exceeded the 100 operations/second Atlas Free planning reference in [DEPLOYMENT.md](DEPLOYMENT.md). Local measurements do not establish Atlas or hosted-service performance.

### Environment and method

- Used only synthetic accounts and challenge data, an isolated MongoDB replica set `rs0` bound to `127.0.0.1:27018`, and a local backend on port `5101`. `HTTP_SESSION_AUTH_ENABLED=false` and `PRODUCT_ARENA_ENABLED=false`. No Atlas, Cloudinary credentials, production credentials, real participant data, or connection to port `27017` was used.
- Versions: Node.js `22.14.0`, npm `11.13.0`, k6 `2.4.0` (portable official release checksum-verified), MongoDB Server `8.2.0`, and `mongosh` `2.5.8`. MongoDB Database Tools/`mongostat` were unavailable; MongoDB metrics came from one-second `serverStatus` samples.
- Ran independent 10-VU/20-second HTTP and Socket.IO baselines, then independent 15-VU/20-second smoke tests. Both smoke tests passed before their independent 15-VU/60-second repeats. No workload exceeded 15 VUs; recovery and review separated workloads. The MongoDB-backed rate-limit store was explicitly enabled and no rate limits were weakened.
- Backend CPU was sampled from process `TotalProcessorTime` every 250 ms. CPU percentages below are relative to one logical CPU; sampled peaks can exceed 100%. Memory is sampled peak working set/private bytes. MongoDB operation rates use the counter delta over the interval bounded by the nearest samples around the k6 workload. Counter totals/rates are raw and include the `serverStatus` sampler; an idle sampler calibration observed two command-counter increments per polling cycle, and no overhead adjustment is applied.
- k6 summary p50/p95 are reported; p99 is nearest-rank from raw k6 JSON samples because the summary did not provide p99. Socket handshake latency is `ws_connecting`; it includes the authorization-probe handshakes. Handlers have no event acknowledgement, so server-side Socket.IO event latency was not measured.

### HTTP results

| VUs / duration | Requests | Requests/s | p50 ms | p95 ms | p99 ms | Unexpected failures / app errors | Expected 401/403 | HTTP 429 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 / 20 s baseline | 454 | 21.36 | 11.02 | 530.03 | 1384.46 | 0 / 0 | 30 | 0 |
| 15 / 20 s smoke | 666 | 31.21 | 10.77 | 450.67 | 1874.39 | 0 / 0 | 45 | 0 |
| 15 / 60 s repeat | 1914 | 31.20 | 10.61 | 145.87 | 638.47 | 0 / 0 | 45 | 0 |

All configured k6 checks passed. The baseline-to-15-VU smoke request rate increased about 46%; 15-VU sustained throughput was 31.20 requests/s. Every HTTP p95 was below 2000 ms. The 15-VU smoke p99 was 1874.39 ms; p99 was recorded but is not the stated acceptance threshold.

### Socket.IO results

| Participant VUs / duration | Successful participant connections | Total handshake attempts | Connect / reconnect / disconnect success | Handshake p50 / p95 / p99 ms | Expected non-owner room rejections | Draft updates sent |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 / 20 s baseline | 120/120 | 130 | 100% / 100% / 100% | 2.31 / 42.46 / 45.15 | 10/10 | 120 |
| 15 / 20 s smoke | 180/180 | 195 | 100% / 100% / 100% | 3.25 / 20.05 / 30.52 | 15/15 | 180 |
| 15 / 60 s repeat | 540/540 | 555 | 100% / 100% / 100% | 1.66 / 15.22 / 22.19 | 15/15 | 540 |

All participant connections and reconnects succeeded. Expected non-owner room-join authorization rejections are separate from transport failures. Draft update counts are client sends, not server acknowledgements.

### Backend resource measurements

| Workload | Average CPU (% of one logical CPU) | Sampled peak CPU (%) | Peak working set MiB | Peak private MiB |
| --- | ---: | ---: | ---: | ---: |
| HTTP 10 VU / 20 s | 32.30 | 158.60 | 80.32 | 136.50 |
| HTTP 15 VU / 20 s | 40.40 | 128.74 | 84.51 | 141.95 |
| HTTP 15 VU / 60 s | 29.02 | 124.53 | 86.64 | 143.38 |
| Socket.IO 10 VU / 20 s | 9.24 | 52.16 | 65.71 | 137.01 |
| Socket.IO 15 VU / 20 s | 14.18 | 70.48 | 67.86 | 120.98 |
| Socket.IO 15 VU / 60 s | 9.72 | 53.45 | 88.41 | 143.28 |

These are backend-process samples, not total-machine utilization.

### MongoDB operation counters and connections

| Workload | Sample interval s | Insert | Query | Command | Delete | Update | Total ops | Raw ops/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| HTTP 10 VU / 20 s | 21.407 | 59 | 1498 | 817 | 149 | 148 | 2671 | 124.77 |
| HTTP 15 VU / 20 s | 21.454 | 71 | 2090 | 1203 | 206 | 143 | 3713 | 173.07 |
| HTTP 15 VU / 60 s | 61.054 | 61 | 5792 | 2483 | 185 | 126 | 8647 | 141.63 |
| Socket.IO 10 VU / 20 s | 20.412 | 0 | 750 | 151 | 0 | 0 | 901 | 44.14 |
| Socket.IO 15 VU / 20 s | 20.352 | 0 | 1125 | 211 | 0 | 0 | 1336 | 65.64 |
| Socket.IO 15 VU / 60 s | 59.933 | 0 | 3286 | 630 | 0 | 32 | 3948 | 65.87 |

Across the sampled runs, `connections.current` peaked at 21 for 10 VUs and 25 for 15 VUs; active connections peaked at 4 and rejected connections remained 0. No MongoDB `E`/`F` severity log entries or rejected connections were observed.

The HTTP workload's database activity exceeded the 100 ops/s Atlas Free planning reference in all three runs, including 141.63 raw ops/s at 15 VU sustained. The test used a local MongoDB server, not Atlas. The HTTP script also exercises a Socket.IO draft workflow, so its database counters represent that combined workload. MongoDB-backed API/route limiters perform additional reads and transaction-backed writes; this explains material database overhead but is a capacity finding, not grounds to weaken rate limits. Evaluate hosted tier capacity and rate-limit-store efficiency before any hosted load claim.

### Integrity, authorization, defects, and validation

- Final synthetic audit: 30 accounts, 43 challenges, and 80 distinct user/challenge submission pairs. There were 40 graded HTTP submissions (all score 90) and 40 Socket.IO drafts. No duplicate pairs, participant-association errors, invalid grading states, expired deadlines, unauthorized challenge records, or unauthorized-host drafts were found. The leaderboard contained exactly the 40 graded records, all score 90, and no drafts.
- The HTTP runs returned 120 expected missing-token/participant-mutation `401`/`403` rejections across the three runs; the Socket.IO runs returned 40/40 expected non-owner room-join rejections. No unauthorized successful mutation, HTTP 429, failed k6 check, backend error-like log line, or MongoDB error severity entry was observed.
- No application defect required a code fix. The checkout's ignored backend dependency tree was incomplete/inconsistent (`helmet` and `express-rate-limit` missing; installed `multer` did not match the lockfile); `npm ci --ignore-scripts --no-audit --fund=false` restored locked dependencies without tracked-file changes. k6 was initially absent and was supplied as a checksum-verified portable binary. A test-audit matcher initially overcounted records; it was corrected and the final integrity audit passed.
- Backend regression suite: **292 passed, 0 failed, 0 skipped** (`node --test --test-concurrency=1`) with all MongoDB test URIs constrained to the disposable `127.0.0.1:27018` replica set. An initial invocation set invalid `PORT=0`; rerunning with valid local port configuration passed. No source or dependency manifest changes were needed.
- Limits: no hosted Atlas measurement, OAuth provider exchange, Cloudinary request, server-side Socket.IO event latency, or independent host-monitor broadcast timing was tested. MongoDB Database Tools were unavailable, and sampler overhead was not subtracted. These limits prevent a hosted-capacity or production-readiness conclusion.

### Cleanup and remaining blockers

Task-owned backend and MongoDB processes were stopped. Ports `5101` and `27018` were verified clear. The existing port `27017` listener remained PID `4196` and was not accessed or modified. The exact disposable task temp directory and generated test-output files were removed; no test archives, secrets, or credentials were staged. Only this handoff and [load-test/README.md](load-test/README.md) are intended documentation changes.

**Remaining Phase 3B.4 blockers:** the local 15-VU run passes its functional/latency criteria, but the measured HTTP workload exceeds the planned Atlas Free 100 ops/s reference. Atlas/hosted capacity remains unverified, server-side Socket.IO event latency is unavailable with the current no-ack handler, and production/staging provider constraints remain outside this local test. Do not start hosted tests or proceed to Phase 3C.0 based on this result alone.
