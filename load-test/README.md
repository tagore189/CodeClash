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

## Controlled 15-VU local verification — 2026-12-20

**Tested commit:** `6d284f77b50748eea87c155053560e91a5ad1125` (`release/core-production`, in sync with origin). **Result:** local functional/latency criteria **PASS**; Atlas Free/hosted capacity remains **BLOCKED / UNPROVEN**. This was an isolated local test, not a hosted pilot. It used synthetic data, `rs0` on `127.0.0.1:27018`, backend port `5101`, `HTTP_SESSION_AUTH_ENABLED=false`, and `PRODUCT_ARENA_ENABLED=false`. No Atlas, production credentials/data, Cloudinary, or port `27017` was used.

Tools: Node.js `22.14.0`, npm `11.13.0`, checksum-verified portable k6 `2.4.0`, MongoDB Server `8.2.0`, and `mongosh` `2.5.8`. MongoDB Database Tools/`mongostat` were unavailable; MongoDB counters and connections were sampled from `serverStatus` once per second. Backend CPU used process CPU-time sampling every 250 ms; memory is sampled peak working set/private bytes. CPU percentages are relative to one logical CPU. Mongo counter deltas/rates include sampler overhead and are not adjusted. HTTP/Socket.IO were first run independently for 20 seconds at 10 VUs, then independently at 15 VUs for 20 seconds; each passed before the corresponding independent 15-VU/60-second repeat. No run exceeded 15 VUs.

### Results

| HTTP VUs / duration | Requests/s | p50 / p95 / p99 ms | Unexpected failures / app errors | Expected 401/403 | HTTP 429 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 / 20 s baseline | 21.36 | 11.02 / 530.03 / 1384.46 | 0 / 0 | 30 | 0 |
| 15 / 20 s smoke | 31.21 | 10.77 / 450.67 / 1874.39 | 0 / 0 | 45 | 0 |
| 15 / 60 s repeat | 31.20 | 10.61 / 145.87 / 638.47 | 0 / 0 | 45 | 0 |

| Socket.IO participant VUs / duration | Connections | Connect / reconnect / disconnect success | Handshake p50 / p95 / p99 ms | Expected non-owner room rejections | Draft updates sent |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 / 20 s baseline | 120/120 | 100% / 100% / 100% | 2.31 / 42.46 / 45.15 | 10/10 | 120 |
| 15 / 20 s smoke | 180/180 | 100% / 100% / 100% | 3.25 / 20.05 / 30.52 | 15/15 | 180 |
| 15 / 60 s repeat | 540/540 | 100% / 100% / 100% | 1.66 / 15.22 / 22.19 | 15/15 | 540 |

| Workload | CPU average / sampled peak (% one logical CPU) | Peak working set / private MiB | MongoDB total ops / raw ops/s |
| --- | ---: | ---: | ---: |
| HTTP 10 / 20 s | 32.30 / 158.60 | 80.32 / 136.50 | 2671 / 124.77 |
| HTTP 15 / 20 s | 40.40 / 128.74 | 84.51 / 141.95 | 3713 / 173.07 |
| HTTP 15 / 60 s | 29.02 / 124.53 | 86.64 / 143.38 | 8647 / 141.63 |
| Socket.IO 10 / 20 s | 9.24 / 52.16 | 65.71 / 137.01 | 901 / 44.14 |
| Socket.IO 15 / 20 s | 14.18 / 70.48 | 67.86 / 120.98 | 1336 / 65.64 |
| Socket.IO 15 / 60 s | 9.72 / 53.45 | 88.41 / 143.28 | 3948 / 65.87 |

MongoDB `connections.current` peaked at 21 (10 VU) and 25 (15 VU), active connections peaked at 4, and rejected connections were 0. No backend error-like lines, MongoDB E/F severity logs, failed k6 checks, or rate-limit responses were observed. Handshake p50/p95 are k6 summary values; p99 is nearest-rank from raw k6 samples. Handshake latency includes authorization probes. The handlers do not acknowledge Socket.IO events, so the draft counts are client sends, not server acknowledgements or server-side event latency.

Final synthetic integrity audit: 30 accounts, 43 challenges, and 80 distinct user/challenge submission pairs; 40 graded HTTP submissions (all score 90) and 40 Socket.IO drafts; leaderboard contained exactly the 40 graded records. No duplicate pairs, participant-association errors, invalid grading states, unauthorized successful mutations, unauthorized challenge records, or unauthorized-host drafts were found. There were 120 expected HTTP authorization rejections and 40 expected non-owner room rejections across the three runs.

The HTTP workflow measured 124.77–173.07 raw MongoDB ops/s, including 141.63 ops/s in the 60-second 15-VU run. That exceeds the 100 ops/s Atlas Free planning reference in [DEPLOYMENT.md](../DEPLOYMENT.md); local MongoDB measurements do **not** prove hosted capacity. The HTTP script also uses Socket.IO for draft workflow, so its database metrics are combined-workflow counts. Mongo-backed rate-limit reads and transaction writes are a capacity consideration; limits were not weakened. Evaluate hosted tier capacity and rate-limit-store efficiency before any hosted load test.

No application code fix was required. The ignored backend dependency tree was incomplete/inconsistent and was restored from the existing lockfile with `npm ci`; k6 was absent and was supplied as a checksum-verified portable binary. A test-audit matcher overcount was corrected. Backend regression validation passed **292/292 tests**, with MongoDB test URIs constrained to the disposable replica set. Full measurements and methodology are in [DEVELOPMENT_HANDOFF.md](../DEVELOPMENT_HANDOFF.md).

Cleanup: task-owned backend/MongoDB processes were stopped; ports `5101` and `27018` were clear; the observed port `27017` listener (PID `4196`) was unchanged and untouched. The exact disposable test directory and generated test-output files were removed. No test archives, credentials, or secrets were staged.
