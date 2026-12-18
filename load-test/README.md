# CodeClash pilot load test runbook

This is a plan only. It has not been run against Render, Atlas, or any shared service. Get written approval and confirm provider limits before generating traffic. Use a dedicated staging deployment and disposable synthetic accounts/challenges. Never use production credentials, real participants, or a shared/local user database.

## Free tools and scenarios

Use k6 (open-source/free) for staged HTTP workloads and a separate Socket.IO-capable test client or a Playwright worker pool for realtime behavior; raw WebSocket scripts do not speak the Socket.IO protocol by themselves. Keep all participants synthetic. Prepare distinct host/participant credentials and challenge IDs in staging before a run.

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
