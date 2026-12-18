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
