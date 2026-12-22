# CodeClash deployment preparation

For the separate V2 pilot on the audit branch, follow [STAGING.md](STAGING.md). The production release instructions below remain separate.

The [V2 checkpoint](docs/ui-redesign/FINAL_RELEASE_READINESS_REPORT.md) has local verification only. Keep release/core-production, manual deployment, production bearer authentication, disabled Product Arena and separate HTTPS preview hosting unchanged. Provider readiness, capacity and restore verification remain open.

## Status and architecture

This is a local preparation for a controlled college pilot, not a deployment authorization or a production-ready sign-off. The target is one Render Free Node web service for the Express API, Socket.IO, and built React/Vite assets, with MongoDB Atlas Free (M0). Product Arena remains disabled. Render automatic deploys are off.

The frontend build is served from `linking/CodeClash/dist` by Express when that directory exists. `/healthz` returns only `{ "status": "ok" }`; SPA navigation falls back to `index.html`, while unknown `/api`, `/socket.io`, and `/uploads` paths retain their normal handling. The HTTP and Socket.IO clients already use same-origin relative URLs. Development remains split across Vite and Express, with the existing Vite proxy.

The Render Blueprint and `.node-version` are scaffolding only. Do not create or deploy cloud resources until the blockers below are resolved and deployment is separately approved. The chosen free service is suitable only for a controlled pilot: free instances sleep after 15 idle minutes, can take about a minute to wake, can be restarted, have ephemeral filesystems, and have no persistent disks. Render explicitly warns against using free instances for production workloads. [Render Free service limitations](https://render.com/docs/free)

## Render configuration

Blueprint: `render.yaml` (validated against the current Render Blueprint field names and Node version guidance on 2026-12-18).

- Type/runtime/plan: `web` / `node` / `free`.
- Branch: `release/core-production`.
- Node: `22.14.0`, pinned in `.node-version` and `NODE_VERSION`.
- Build: `npm ci --prefix Backend/unified && npm ci --prefix linking/CodeClash && npm run build --prefix linking/CodeClash`.
- Start: `npm start --prefix Backend/unified`.
- Health: `/healthz`.
- Automatic deploy: off (`autoDeployTrigger: 'off'`); deploys must be initiated manually in the dashboard after review.
- Secrets use `sync: false`; no secret values are in this repository.

The Blueprint's service name and matching `CORS_ORIGINS` value may need adjustment if the name is unavailable in the account. Keep `CORS_ORIGINS` equal to the exact HTTPS origin shown by Render. `PORT` is supplied by Render; the app binds to `0.0.0.0`.

The build/start and Blueprint schema were reviewed against [Render's Blueprint YAML reference](https://render.com/docs/blueprint-spec), [Node version guidance](https://render.com/docs/node-version), and [health check documentation](https://render.com/docs/health-checks). No Render account, service, or deploy was created.

## Required environment variables

Set the values in the Render dashboard; do not store secrets in Git.

Required by production config:

- `NODE_ENV=production`
- `PORT` (provider supplied)
- `MONGO_URI` (Atlas application database connection string using a dedicated least-privilege database user)
- `JWT_SECRET` (long, cryptographically random production secret; never reuse development/test values)
- `CORS_ORIGINS` (exact HTTPS origin of this same-origin app, with no path or trailing slash)
- `HTTP_SESSION_AUTH_ENABLED=false`
- `PRODUCT_ARENA_ENABLED=false`

Optional and configure only when used:

- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI`
- `TRUSTED_PROXY_CIDRS` (must not be guessed; see proxy blocker)
- `EXECUTABLE_PREVIEW_ORIGIN` (exact HTTPS origin of the isolated preview host)
- `IMAGE_STORAGE_PROVIDER=cloudinary`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `API_RATE_LIMIT_WINDOW_MS`, `API_RATE_LIMIT_MAX_REQUESTS`, `LOGIN_RATE_LIMIT_WINDOW_MS`, `LOGIN_RATE_LIMIT_MAX_FAILURES`, `LOGIN_IP_RATE_LIMIT_MAX_FAILURES`, `REGISTRATION_RATE_LIMIT_WINDOW_MS`, `REGISTRATION_RATE_LIMIT_MAX_ATTEMPTS`, `REGISTRATION_IP_RATE_LIMIT_MAX_ATTEMPTS`

Do not set `RATE_LIMIT_STORE=memory` in production. Production selects the MongoDB-backed store. Do not enable cookie sessions or Product Arena.

## MongoDB Atlas setup and readiness

No Atlas cluster was created or accessed. After approval, create/select the account/project and Free cluster manually. Create a dedicated database user for the app with only the required database permissions. In Atlas Network Access, allow the Render service's current **outbound** IP ranges for its selected region; never use `0.0.0.0/0`. Render's outbound ranges are not the inbound proxy addresses and must not be used as `TRUSTED_PROXY_CIDRS`. Keep a local break-glass admin separate from the app user.

Atlas Free clusters are three-node replica sets, so MongoDB multi-document transactions are supported in principle and fit the MongoDB-backed rate-limit store. The application opens one Mongoose connection pool per Node process and reuses it; do not construct clients per request. The startup path connects once, syncs User indexes, creates OAuth transaction indexes, and starts the server. The MongoDB rate-limit collection creates its index lazily. Product Arena indexes/workers are skipped while disabled. Rate-limit transactions fail closed on MongoDB errors.

Important Free limits include 500 concurrent connections, 100 operations/second, 0.5 GB storage including indexes, and 10 GB inbound plus 10 GB outbound transfer per rolling seven days. This is a material concern for 50–200 participants: each HTTP API request also consults the shared MongoDB rate-limit store, and realtime submissions/leaderboard work add database load. Existing leaderboard results are bounded, but the Free cluster cannot be declared adequate until representative load testing measures its operation rate, storage growth, and connection use. [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)

Transactions require a replica set or sharded cluster; standalone MongoDB is insufficient. Atlas Free clusters are replica sets. [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)

Backups need an explicit policy before real user data is accepted. Atlas documents manual `mongodump`/`mongorestore` as an option for Free clusters; those exports are not scheduled or retained by Atlas. Free cluster managed backups are not a dependable baseline and are not enabled here. Define an encrypted, access-controlled backup location, cadence, retention, owner, and restore rehearsal before launch. Do not run backup/restore against any live cluster during preparation. [Atlas backup and restore](https://www.mongodb.com/docs/atlas/backup-restore-cluster/)

**Backup/restore rehearsal (synthetic, completed):** `load-test/backup_restore.ps1` was rehearsed against an isolated disposable MongoDB 8.2 replica set on `127.0.0.1:27018` (replica set `rs0`) with synthetic data (3 users, 2 challenges, 5 submissions, 3 grades, 2 images, indexes). `mongodump`/`mongorestore` (MongoDB Database Tools 100.20.1) produced a gzipped archive; restore into a separate `codeclash_*` database restored all 15 documents with 0 failures, preserved collection counts, document IDs, full document content, grade→submission relationships, and indexes (`users.email_1` unique; `submissions.challengeId_1_participantId_1` and `participantId_1_submittedAt_-1`). Backup/restore durations: ~0.18s/0.32s (direct tools) and ~0.37s/4.23s (through the script). Six safeguards verified: restore-to-source rejected, restore-to-existing-target rejected, port 27017 URI rejected, non-synthetic source rejected, in-repo archive rejected, backup-without-recipient rejected. A defect was fixed: native stderr output under `$ErrorActionPreference='Stop'` raised `NativeCommandError` and aborted `mongodump`; the script now isolates native commands to `Continue` and checks exit codes. Remaining blocker: `age` (for at-rest encryption) is NOT installed in this environment; the rehearsal used a non-functional stand-in to exercise the script control flow, so real encrypted backup/restore still requires an approved `age` binary.

## Proxy, HTTPS, and rate limits

The app deliberately defaults to trusting no forwarded proxy headers. This prevents forged `X-Forwarded-For` from influencing client identity, but on Render it means the current process sees the edge proxy address for all clients, and `req.secure` may not reflect TLS terminated at the edge. That can collapse IP rate limits onto one shared key and prevent the app's conditional HSTS header from being emitted.

Render describes its public edge as Cloudflare plus Render load balancers; its material does not provide a stable narrow ingress CIDR contract suitable for this repository's strict CIDR allowlist. Do not set `TRUSTED_PROXY_CIDRS` to Render outbound ranges or `0.0.0.0/0`, and do not trust arbitrary client-provided forwarded headers. Before deployment, obtain and verify the actual peer/header behavior through an authorized staging service or select a supported trust model (for example a provider-documented trusted hop with header sanitization), then test spoofed `X-Forwarded-For`, HTTPS detection, HSTS, and per-client rate limits. [Render edge and client IP discussion](https://render.com/articles/how-render-handles-ddos-attacks), [Render outbound ranges](https://render.com/docs/outbound-ip-addresses).

Current limits are documented in `Backend/unified/HTTP_SECURITY.md`. The 10,000-per-IP general budget is intended for shared campus NAT, while login and registration retain stricter IP and account limits. Measure real use and database transactions before changing any limits. Socket.IO handshake origin checks, room authorization, bounded event limits, periodic session revalidation, and immediate guarded broadcasts remain in place. The bearer mode remains the only production authentication mode currently allowed; production rejects cookie authentication.

## CSP, previews, and release blocker

The Vite CSP is report-only. The production Express response does not yet enforce a CSP. Compiler and monitor workflows create `srcDoc` iframes that execute participant-authored HTML and JavaScript (`sandbox="allow-scripts"`); this is a central challenge-review/preview path, not a dispensable decorative feature. The Stage 6 instruction says to stop and report this dependency when previews are essential, so this preparation has not silently removed or disabled them.

Before launch, approve and implement a separate preview origin (the proposed Cloudflare Pages origin) with strict host separation, no app authentication cookies/tokens, no same-origin access to the main app, an explicit `frame-src` allowlist, and a message/data protocol that transfers only the preview payload. Then enforce a production CSP on the main app without `unsafe-inline` scripts, and test that legitimate app flows pass while injected parent-page scripts and unauthorized frames are blocked. Do not publish the preview host or enable executable previews without separate approval. This is a hard Phase 3B.4 blocker.

## OAuth callbacks

After the final Render origin is known, register exact HTTPS callbacks with each OAuth provider:

- Google: `https://<render-service>.onrender.com/api/auth/google/callback`
- GitHub: `https://<render-service>.onrender.com/api/auth/github/callback`

Set matching `GOOGLE_REDIRECT_URI` / `GITHUB_REDIRECT_URI` plus client ID and secret in the service dashboard. Test callback and failure paths only in a separately approved staging setup. OAuth is optional; leave credentials unset if the feature is not configured.

## Filesystem-backed uploads

Both profile avatars and challenge images are stored beneath `Backend/unified/uploads/images`; MongoDB records their local `/uploads/...` URLs. Render Free's filesystem is ephemeral and is lost on restart, redeploy, or idle spin-down. The image features are user data, so this loss is not acceptable as an undocumented pilot behavior. This preparation does not disable uploads or silently accept loss. Before accepting user uploads, select and approve durable object storage (not included in the ₹0 plan), or explicitly approve disabling both upload paths and migrating/cleaning existing references. This is a separate blocker.

## Reproducible load test plan

See [`load-test/README.md`](load-test/README.md) for the staged free-tool runbook. Do not run against shared or production infrastructure without explicit provider-limit confirmation and approval. The plan uses synthetic accounts/challenges, tests 10, 25, 50, 100, 150, and 200 concurrent users, and records HTTP latency/error rates, Socket.IO connects/reconnects, CPU/memory, MongoDB ops/connections, rate-limit responses, submissions, and leaderboard consistency. No load test was run during this preparation.

## Local verification, rollback, and manual operation

Build/test locally using disposable databases only. Never point automated tests to Atlas or the existing local MongoDB on port 27017. At deployment time, use Render's manual deploy action only after reviewing the selected commit, config diff, Atlas access list, secrets, proxy model, CSP/preview decision, backup plan, and upload persistence choice. Auto deploy remains off.

For rollback, use Render's dashboard to redeploy the last known-good deploy/commit. Verify `/healthz`, login, challenge access, Socket.IO reconnect, submission persistence, and CSP after rollback. Database schema/index changes must remain backward compatible across the rollback window; take and verify an authorized Atlas backup before any destructive migration. This repo does not currently automate Atlas backup or migration rollback.

## Remaining Phase 3B.4 blockers

1. Separate-origin executable preview design/implementation and an enforced production CSP need approval and browser verification.
2. Render trusted proxy/header behavior needs an authorized staging observation and a safe configuration for `TRUSTED_PROXY_CIDRS`, HTTPS detection, HSTS, and correct client-IP rate limits.
3. Persistent user upload storage or explicit approval to disable avatar and challenge-image uploads is required.
4. Atlas Free's 100 ops/s, 500-connection, and 0.5 GB storage limits must be evaluated with representative synthetic load and an approved backup/restore plan.
5. Cloud OAuth callback registrations and real hosted header/health checks require the final service origin and user-managed account setup.

No account creation, Atlas connection, cloud resource creation, deployment, commit, push, Phase 3B.5 work, or Product Arena enablement occurred.

## Architectural blocker resolution implementation update — 2026-12-18

The local code now contains a separate-origin executable preview runner under `preview-runner/`, an enforced production Express CSP, and a signed Cloudinary storage adapter. These implementations supersede the earlier paragraphs that described them as not yet implemented. The production app must set an exact HTTPS `EXECUTABLE_PREVIEW_ORIGIN`; build the runner with the app origin as `PREVIEW_PARENT_ORIGIN`, then host it separately. Do not host the runner on the authenticated app origin.

Production image uploads require `IMAGE_STORAGE_PROVIDER=cloudinary` plus server-only `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. Local disk storage is restricted to development/test. Existing local image records can be reviewed with `npm run migrate:images` against a synthetic local MongoDB on port 27018; execution is separately gated and no migration has been run.

Cloudinary's current Free plan provides 25 monthly credits shared across storage, transformations, and bandwidth; monitor usage before the pilot and do not assume the quota covers 50–200 participants. See [Cloudinary billing and plans](https://cloudinary.com/documentation/billing_and_plans).

`load-test/http.js`, `load-test/socketio.js`, and `load-test/backup_restore.ps1` are preparation tools only. The k6 scripts bound duration and VUs and require an explicit opt-in for non-loopback targets. The backup script accepts only synthetic/test loopback MongoDB on port 27018, uses `age` encryption, and requires archives outside the repository. The backup/restore rehearsal against an isolated synthetic replica set completed successfully (15 documents restored with 0 failures; counts, IDs, content, relationships, and indexes verified; destructive and input-validation safeguards all confirmed), after fixing a native-stderr abort defect. No hosted test, live upload, backup, restore, or load run has occurred, and real `age`-encrypted backups remain unverified until an `age` binary is approved. Render proxy CIDRs and real hosted headers still require observed staging facts; Phase 3B.4 remains blocked until those deployment checks and provider configuration are completed.

**Encrypted backup verification update (2026-12-18):** The earlier statement in this document that real age encryption remained unverified is superseded. Using `age`/`age-keygen` 1.4.0, the existing backup script produced a 2,406-byte age-encrypted archive in 579 ms and restored it with the correct disposable identity in 2,402 ms against a fresh synthetic loopback MongoDB on port 27018. Wrong-key and corrupted-archive restores were rejected before `mongorestore`, leaving their targets unchanged. All 6 synthetic documents, relationships, and indexes matched; plaintext intermediates were removed on backup success, both decryption failures, and restore success. Task keys, archives, the database process, and temp files were removed; no key or archive was staged or tracked. Production still needs an approved encrypted backup destination, access controls, schedule, retention, owner, and staging restore plan. Quiesce Atlas M0 writes during database dumps; MongoDB dumps omit Cloudinary image bytes. This verification used synthetic data only and does not remove the hosted/provider blockers listed above.
