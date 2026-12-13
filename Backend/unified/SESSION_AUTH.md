# Session authentication foundation

## Current authentication remains active

The active API continues to issue and accept the existing HS256 bearer JWTs. Password signup/login and Google/GitHub callback routes return tokens, and the React app stores them in `localStorage` and sends `Authorization: Bearer ...`. `/api/profile/me` is the current-user profile endpoint. The current logout behavior only clears browser storage; there is no server logout route. Socket.IO continues to authenticate its handshake bearer token.

The session model, service, cookie helpers, and prepared session middleware are not mounted by `appServer.js` and are not used by signup, login, OAuth callbacks, profile routes, or Socket.IO. No cookie-only authentication path is active. Existing token consumers remain unchanged.

## Session records and tokens

Sessions use a cryptographically random 32-byte identifier. Only its SHA-256 hash is stored in MongoDB; the browser-facing token is a signed HS256 JWT containing the identifier, subject, purpose, issuer, audience, and expiration. Verification constrains the algorithm, issuer, audience, token purpose, subject, and expiration, then checks the session record, revocation timestamp, explicit database expiration, user association, and current user record. TTL deletion is cleanup only and is not relied on for expiry enforcement.

`SESSION_TTL_SECONDS` defaults to 86,400 seconds and is bounded to seven days. The session collection has unique identifier-hash, user/expiry, and TTL expiry indexes.

## Cookie rules

The session cookie helper uses `HttpOnly`, `SameSite=Lax`, `Path=/`, a bounded `Max-Age` and `Expires`, and no `Domain` attribute. Production always uses a `__Host-` cookie name and `Secure`; deployment must use HTTPS. Clearing preserves the same path and security attributes.

Cookies default to `Secure` outside production too. `SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT=true` is the explicit opt-in for local HTTP development; it is accepted only when `NODE_ENV=development`. Production rejects this opt-in and cannot disable `Secure`. Configure `SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT=false` for HTTPS development or production.

## CSRF and HTTP session migration

Password signup, password login, OAuth callback completion, current-user lookup, logout, and protected HTTP routes use server-side sessions issued as HttpOnly cookies. Unsafe cookie-authenticated requests require an exact trusted Origin or strict Referer fallback and a signed, session-bound CSRF token supplied in the `X-CSRF-Token` header and matching CSRF cookie.

Pre-authentication flows use a separate short-lived, HttpOnly browser-context cookie and signed CSRF token. OAuth initiation and OAuth callback state remain independent: provider callbacks continue to require and atomically consume their one-time browser-bound OAuth state transaction. Provider callbacks are not driven by a client-controlled role or provider email.

Logout uses POST, validates the current session and CSRF context, revokes only that server-side session, and clears the session and CSRF cookies. Logout-safe handling also clears browser state for already expired or revoked sessions.
