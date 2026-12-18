# CodeClash pilot load test runbook

This runbook contains the staged load plan and a local smoke record. No test has been run against Render, Atlas, or any shared service. Get written approval and confirm provider limits before generating hosted traffic. Use a dedicated staging deployment and disposable synthetic accounts/challenges. Never use production credentials, real participants, or a shared/local user database.

## Free tools and scenarios

Use k6 (open-source/free) for the HTTP and realtime workloads. `socketio.js` uses k6's raw WebSocket transport while implementing the Engine.IO v4 handshake and Socket.IO v5 namespace, event, and ping/pong packets. Keep all participants synthetic. Prepare distinct host/participant credentials and challenge IDs in staging before a run.

Run six independent stages, with at least a 10-minute cooldown and review between stages:

| Stage | Concurrent synthetic users | Suggested hold | Goal |
| --- | ---: | ---: | --- |
| 1 | 10 | 10 min | Establish baseline and correctness |
| 2 | 25 | 10 min | Check shared-IP and database growth |
| 3 | 50 | 10 min | First target cohort |
| 4 | 100 | 10 min | Verify queueing and reconnect behavior |
| 5 | 150 | 10 min | Identify saturation before peak target |
| 6 | 200 | 10 min | Upper target only if earlier stages remain healthy |

Per virtual user, model login, challenge list/detail reads, Socket.IO connect and authorized room join, a bounded code update, a submission, leaderboard read, and graceful disconnect/reconnect. Pace requests with realistic think time; do not create a tight loop. Keep password attempts valid so abuse limits are not accidentally exercised. Separately run a small, deliberately invalid-login check to confirm protective limits without exhausting shared limits.

## Measurements and stop conditions

Record p50/p95/p99 latency, HTTP status and error rate by route, WebSocket handshake success and time to connect, disconnect/reconnect success, CPU and memory, MongoDB ops/sec and active connections, rate-limit responses, persisted submission count, and leaderboard totals/ordering. Compare submitted records with database state after each run.

Stop a stage if HTTP 5xx exceeds 1% for 2 minutes, p95 latency exceeds 2 seconds for 2 minutes, WebSocket connection success falls below 99%, MongoDB approaches 80% of its 500-connection limit, Atlas throttles, or data/leaderboard checks fail. Do not continue a higher stage until the cause is understood. The 2-second/1% values are pilot acceptance thresholds to ratify before testing, not measured guarantees.

## Execution record template

For every run, record: date/time, tested commit, environment URL, operator approval, exact stage/VU schedule, synthetic data set, tool/version, result file location, provider service metrics, Atlas ops/connections/storage/transfer, pass/fail by stop condition, cleanup performed, and follow-up actions. Store credentials outside the repository and redact them from logs.

Do not apply these workloads to production or a college-wide shared environment without provider-limit confirmation and explicit approval.

## Executable bounded scripts

`http.js` authenticates one pre-seeded synthetic host and participant per VU, checks missing-token and participant-mutation authorization boundaries, creates a host-owned challenge, reads challenge and submission state, connects to Socket.IO, joins the challenge, writes a draft, submits it, grades it, and reads the leaderboard. Later iterations reconnect and read the leaderboard without duplicating submissions. Expected 401/403 authorization rejections are checked separately from unexpected request failures. It requires the account pools `SYNTHETIC_HOST_EMAIL_PREFIX-<VU>@example.test` and `SYNTHETIC_PARTICIPANT_EMAIL_PREFIX-<VU>@example.test`, with a shared synthetic `SYNTHETIC_PASSWORD`.

`socketio.js` authenticates one participant bearer token per VU, reconnects, joins a synthetic challenge, and sends bounded code updates. It checks that a non-owner host is rejected from the challenge room and records connection, reconnect, rejection, and update-send counts. Supply tokens as comma-separated `SYNTHETIC_PARTICIPANT_TOKENS` (or the JSON-array `SYNTHETIC_PARTICIPANT_TOKENS_JSON`), plus `SYNTHETIC_CHALLENGE_ID` and `SYNTHETIC_UNAUTHORIZED_HOST_TOKEN`. The backend handlers do not acknowledge `join-challenge` or `code-update`, so event acknowledgement and server-side event latency are not available from this script. Both scripts default to one VU for 30 seconds, cap runs at 200 VUs and 300 seconds, and refuse non-loopback targets unless `LOAD_TEST_APPROVED=true`. They do not create accounts through signup. Each VU in `http.js` owns one synthetic host account and one synthetic participant account; stage 6 therefore requires up to 200 of each role. The script creates challenge and submission records, so use a dedicated synthetic environment and clean those records after each run.

Example bounded loopback run after `k6` is installed, an isolated local service is running, and synthetic account pools are seeded:

```powershell
$env:TARGET_URL = 'http://127.0.0.1:5000'
$env:SYNTHETIC_HOST_EMAIL_PREFIX = 'load-host'
$env:SYNTHETIC_PARTICIPANT_EMAIL_PREFIX = 'load-participant'
$env:SYNTHETIC_PASSWORD = '<synthetic-only-password>'
$env:VUS = '1'
$env:DURATION_SECONDS = '10'
k6 run load-test/http.js
```

`backup_restore.ps1` is plan-only by default. It accepts only `CODECLASH_SYNTHETIC_MONGO_URI` on `127.0.0.1:27018`/`localhost:27018` and a `codeclash_synthetic*` or `codeclash_test*` database. Backup requires an `age` recipient and places the encrypted archive outside the workspace. A plaintext archive is held briefly in a uniquely named `%TEMP%\codeclash-backup-*` directory, whose path is printed and which is removed in `finally`. Restore decrypts into a separate `codeclash_*` database and similarly prints and removes its unique temporary directory. These scripts have not been executed against user data.

## Local smoke verification — 2026-12-18

Ran `http.js` and `socketio.js` for 20 seconds each at 1, 5, and 10 VUs against a disposable MongoDB replica set on `127.0.0.1:27018` and local backend on `127.0.0.1:5101`. The backend used synthetic data, `HTTP_SESSION_AUTH_ENABLED=false`, and `PRODUCT_ARENA_ENABLED=false`. No production frontend, hosted endpoint, Cloudinary credentials, or port 27017 was used. All configured k6 thresholds passed; the exact metrics and integrity audit are recorded in `DEVELOPMENT_HANDOFF.md`.

The local smoke data was isolated in a disposable database. The database and backend processes were stopped, ports 27018 and 5101 were verified clear, and task-created temporary files were removed. This smoke is functional evidence only; it does not establish hosted capacity, provider limits, or production readiness.
