# HTTP and realtime security controls

## HTTP boundary

- Helmet sets baseline response headers. When a built frontend is present, Express serves the same-origin React application and its static assets; `/healthz` is a minimal, non-sensitive health endpoint.
- CORS and unsafe-method origin checks use exact configured origins. Configure `CORS_ORIGINS` with the frontend's complete scheme/host/port origin.
- JSON request bodies are limited to 2 MiB, use the simple query parser, and reject MongoDB operator and prototype-pollution keys. The bound accommodates three 100,000-character editor fields including worst-case UTF-8/JSON escaping; challenge file collections have a separate 1.5 MB serialized-size limit.
- Authentication responses are not cached. Errors are returned with a request ID and a generic message; structured server logs contain the request ID, route/method, event name, and error class, never request bodies, credentials, cookies, tokens, or submitted code.
- Image uploads accept JPEG, PNG, GIF, and WebP with matching file signatures, a 5 MiB file limit, bounded multipart fields, and generated filenames. SVG is intentionally rejected.
- Public list endpoints have bounded results; expand them only with explicit pagination.

## Rate limits

Production uses a MongoDB-backed store shared by all backend instances. Counters and capacity reservations are atomic, each limiter is capped at 10,000 active keys, and expired entries are cleaned during new-key allocation. Keys are SHA-256 digests; raw IP addresses, account emails, and user identifiers are not written to the collection. MongoDB transaction or availability errors fail closed through the HTTP error handler. Development and tests use the bounded in-memory store unless `RATE_LIMIT_STORE=mongodb` is explicitly selected; that store is process-local and resets on restart.

| Area | Limit |
| --- | --- |
| All `/api` requests | 10,000 per IP per 15 minutes (configurable; ~11.1 requests/second averaged across a shared IP) |
| Failed logins | 10 per normalized-email key and 300 per IP per 15 minutes; successful responses do not consume either failure budget |
| Registration | 3 per normalized-email key and 1,200 per IP per hour |
| OAuth initiation / callback | 20 / 30 per IP per 10 minutes |
| CSRF initialization | 120 per IP per minute |
| Contact submissions | 3 per normalized email and 300 per IP per hour |
| Profile upload | 30 per IP per hour and 10 per user per hour |
| Challenge mutations / deadline reassignment | 30 per user per minute / 3 per user per hour |
| Submission mutations / grading | 120 per user per minute / 60 per user per minute |
| Profile mutations | 30 per user per minute |
| Product Arena mutations / submissions | 60 / 30 per user per minute |
| Product Arena AI generation / improvement | 10 / 20 per user per hour |
| Product Arena evaluation / repository inspection | 20 / 5 per host per hour |

The general per-IP budget is deliberately generous for shared campus NAT. The previous default of 3,000 requests per 15 minutes averaged only 3.33 requests/second for everyone behind one IP; the new default allows a synthetic load of 500 participants each making 20 API requests in that window (10,000 total) without throttling, with no extra headroom for additional requests from that IP. The separate failed-login IP budget slows password spraying without charging successful logins; registration has an aggregate IP budget so rotating email addresses cannot evade all limits. Tune against measured deployment traffic before increasing these values.

## Reverse proxies

`TRUSTED_PROXY_CIDRS` defaults to empty, so forwarded client-IP headers are ignored. When deployed behind a proxy, set it only to the proxy's actual, controlled addresses or narrowly scoped CIDRs. Do not trust arbitrary `X-Forwarded-For` values or broad public networks. The configuration accepts at most 20 literal IPs/CIDRs and requires at least `/16` IPv4 or `/32` IPv6 prefixes.

## CSP and user previews

Vite development and preview servers send a **report-only** CSP. It allows inline scripts because CodeClash previews execute user-authored HTML/JavaScript inside sandboxed `srcDoc` iframes, and it does not allow `unsafe-eval`. Report-only does not block content and is not a production policy.

The production CSP is not yet implemented. Before deployment, enforce and test a production policy and isolate executable user previews on a separate origin. Do not claim production preview isolation based on the Vite development headers.

## Realtime authorization

Socket.IO authenticates at handshake, checks challenge authorization on room join and sensitive updates, and periodically revalidates actors. Each periodic check has a five-second timeout; a timeout fails closed by disconnecting that socket. When a same-origin browser polling request omits `Origin`, the handshake requires a `Referer` whose exact origin is configured; missing or untrusted origins/referers remain rejected in cookie mode and production. Logout revokes the database session and disconnects its registered sockets. The default 30-second revalidation interval is not a guaranteed maximum: event-loop stalls can still delay the timer, while protected outgoing broadcasts revalidate recipients immediately before delivery.

## Development-only flags

Keep `HTTP_SESSION_AUTH_ENABLED=false` and `PRODUCT_ARENA_ENABLED=false` unless a specifically authorized isolated test requires otherwise. Production cookie authentication is rejected by configuration. Never use production credentials or databases for local/integration tests.
# Phase 3B.4 Architecture and staging verification — 2026-12-18

## Enforced production CSP

The production Express app sends an enforced `Content-Security-Policy` on API and same-origin static responses. `script-src 'self'` disallows inline script and `unsafe-eval`; `frame-src` allows only the configured executable-preview origin; `frame-ancestors 'none'` prevents embedding of the main app; `object-src 'none'`, `base-uri 'self'`, and `form-action 'self'` restrict legacy execution and navigation paths. `connect-src 'self' wss:` supports same-origin HTTP and secure Socket.IO. `worker-src 'self' blob:` preserves app workers. `img-src` permits same-origin, data/blob images, Cloudinary delivery, and the Google/GitHub avatar hosts used by OAuth. `font-src` permits same-origin, data fonts, and Google Fonts.

`style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` retains inline **styles only** because existing React views use inline style properties. It does not enable inline JavaScript or `unsafe-eval`. Remove the style exception only after converting those component styles and verifying the production UI. Helmet's `X-Frame-Options` header is disabled because it would block the explicitly allowed cross-origin preview iframe; `frame-ancestors 'none'` protects the main app instead.

Chromium enforcement test: `npm run test:preview-isolation` mounts the real React preview component, then serves the production CSP builder's policy and verifies a same-origin script executes while an inline script and a non-allowlisted frame are blocked. The production Express integration test also checks the emitted CSP header. A final-host end-to-end check remains required.

## Executable preview boundary

Compiler and Monitor previews run in an outer cross-origin frame with `sandbox="allow-scripts"`; participant HTML/JavaScript runs in a nested frame with the same minimum sandbox permission. Neither frame has `allow-same-origin`, forms, popups, downloads, top navigation, or application credentials. The runner accepts messages only from the exact build-time parent origin and parent window. The app checks the outer frame source, opaque `null` event origin, plain-object schema, message type, 128-bit channel ID, and 500,000-byte document bound together. Opaque origin alone is not trusted. Both frames use no-referrer behavior. Runner CSP sets `connect-src 'none'`, denies forms and network-connected workers, and restricts image/media sources to data/blob. The app recreates the preview frame to reset it.

The browser test attempts parent DOM/storage access, a privileged API fetch, top navigation, and a popup; it verifies these are denied and that app state is unchanged. This architecture separates origins and privilege. It does **not** impose a hard CPU/time quota on participant JavaScript. Infinite loops or memory exhaustion can make a tab or browser process unresponsive; reset/reload may require closing the tab if the browser cannot service UI events. This is a remaining resource-exhaustion risk and must be considered in the pilot acceptance decision.

## Proxy and shared-IP staging procedure

Render's web-service documentation states that its edge terminates TLS and forwards HTTP to the service. It does not provide an application-ready stable ingress CIDR list in the web-service setup documentation. Do not trust a guessed network, Render outbound ranges, or arbitrary caller-supplied `X-Forwarded-*` values. Keep `TRUSTED_PROXY_CIDRS` empty until the actual proxy peer and header behavior are verified. See [Render Web Services](https://render.com/docs/web-services) and [Render inbound IP rules](https://render.com/docs/inbound-ip-rules); inbound IP allowlists are a separate feature and are not proxy trust settings.

Before setting proxy trust in a dedicated staging service:

1. Record the service socket peer, Express `req.ip`, `req.ips`, and `req.secure` for an ordinary HTTPS request using a temporary staging-only diagnostic endpoint. Return no request headers, cookies, or secrets; remove the endpoint before a production release.
2. Send a request with a forged `X-Forwarded-For` containing a second synthetic IP. Verify the app still derives the actual client address from a verified platform header/hop. Repeat with multiple comma-separated values and an untrusted direct request.
3. Send HTTPS through the public Render URL with and without a client-supplied `X-Forwarded-Proto`; verify TLS detection reflects the platform connection and cannot be changed by the caller. Confirm plain HTTP redirects at the Render edge.
4. Only after the trust chain is proven, configure the narrowest verified proxy CIDRs. Repeat spoof tests; confirm `req.ip`, pre-auth IP limits, account limits, and authenticated identity limits. If Render does not provide a verifiable proxy boundary for the service, leave Express proxy trust disabled and rely on edge-managed HTTPS; do not emit HSTS based on untrusted forwarded headers.
5. Simulate the expected college NAT with synthetic accounts. Measure login/signup pre-auth limits and authenticated account limits separately. Review MongoDB-backed limiter operations, throttles, and connections; do not switch production to the process-local memory store.

No hosted staging request was made. `TRUSTED_PROXY_CIDRS` remains pending; conditional app HSTS is only set when Express considers the request secure through a trusted connection.

## Image storage and data visibility

Production requires Cloudinary signed server-side uploads; the API secret is not returned to the frontend. Files are limited to 5 MiB, supported raster formats only, validated by signature and bounded dimensions (maximum 10,000 per axis and 25 megapixels), then transformed to a 1,600-pixel maximum with automatic quality and profile metadata stripping. SVG is rejected. Public delivery URLs are stored with provider asset IDs. Profile replacement is scoped to the authenticated profile; challenge replacement/deletion is scoped to the owning host. New references are persisted before old Cloudinary assets are deleted. Failure cleanup removes the new asset when persistence fails; failed old-asset cleanup is logged for follow-up.

Cloudinary's current Free plan has 25 monthly credits shared across storage, transformations, and bandwidth; quota must be monitored against the actual pilot workload before accepting uploads. See [Cloudinary billing and plans](https://cloudinary.com/documentation/billing_and_plans). The 5 MiB file cap and bounded transformation reduce per-upload use but do not guarantee the free quota is sufficient.

Challenge records are publicly listed by the existing API, and Cloudinary delivery URLs are public. Do not put private or unpublished assets in this public-image path; authenticated Cloudinary delivery would require a separate access-controlled design. The current product has no private challenge-image delivery mechanism.

## Atlas Free backup and restore preparation

The zero-cost target cannot rely on Atlas automatic backups. Current MongoDB documentation says optional Free-cluster daily snapshots are a billed private-preview subscription, and M0 command-line tools do not support `mongodump --oplog` or `mongorestore --oplogReplay`. Plan an application write freeze/maintenance window for each database dump; a plain dump during active writes is not a single point-in-time backup. Do not back up the `admin` database. See [Atlas Free Cluster Limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), [Atlas Free Cluster Backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/), and [mongodump](https://www.mongodb.com/docs/database-tools/mongodump/).

For a real Atlas backup, the designated backup owner should use an ACL-protected MongoDB Database Tools `--config` file containing the URI, a least-privilege read account, and an encrypted archive outside Git/workspace storage. MongoDB recommends `--config` for sensitive URI/password values; do not place credentials in command history or print them. Quiesce app writes, run a database-scoped `mongodump --db <application-db> --archive=<protected-temp> --gzip`, encrypt with `age` to an independently stored recipient key, verify archive hash and restore into a separate disposable database/cluster, then securely remove the plaintext archive. Restore does not use oplog replay on M0. Verify user/challenge/submission counts and representative login, challenge, submission, grading, and leaderboard workflows.

Assign one backup owner and one independent restore custodian before accepting real user data. Suggested policy: one pre-contest backup, one post-contest backup, and at least three encrypted copies retained for a documented period; confirm retention capacity and key ownership before adopting it. Atlas M0 snapshots and the manual backup procedure do not copy Cloudinary bytes. Keep Cloudinary assets and public IDs for the full retention window, inventory asset counts, and do not bulk-delete assets during restore/rollback. No Atlas/Cloudinary account, backup, restore, or real data was used here. The repository PowerShell rehearsal tool deliberately accepts only synthetic loopback MongoDB on port 27018.
