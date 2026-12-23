# Staging account security

Staging requires HTTP_SESSION_AUTH_ENABLED=true and the separate HTTPS preview origin. A change from bearer mode requires a new login. Production cookies require HTTPS. Admin access additionally requires a passkey on the configured account. Enroll within ten minutes of a new Google sign-in. The server grants fifteen minutes of administration per successful verification. A lost passkey requires operator identity verification, revocation of owner sessions and removal of that owner's passkey record before re-enrollment. Do not grant access based on an email address alone.

Set RESEND_API_KEY and EMAIL_FROM only in Render after verifying the sending domain. Once both are present, password accounts need mailbox verification. Existing local users can use Verify email or reset password on Login. Each request replaces the previous link. Links last fifteen minutes. Password changes invalidate older sessions. OAuth-only accounts continue to use the original provider. Review security_notice_failed and verification_delivery_failed events and rate_limit_reached counts in Render. Rotate exposed provider secrets at the issuing provider and remove their old versions.

Run node scripts/verify-admin-passkey.mjs and node scripts/check-local-concurrency.mjs for loopback checks with simulated persistence. Validate storage and Socket.IO against a disposable replica set separately.

## Backup operations

Use a trusted machine with MongoDB Database Tools and age. Supply DUMP_CONFIG as the path to an owner-only JSON file containing a uri field with a read-only staging Atlas URI. JSON is accepted as YAML by the Database Tools. Set AGE_RECIPIENT to the public age recipient. Run node scripts/staging-backup.mjs backup with a new archive path outside the repo during a quiet window. The script streams directly into age and excludes session, OAuth transaction and rate-limit collections. Backups contain personal data and credential hashes. Keep the private identity separately and restrict access.

For a rehearsal, use an isolated encrypted machine and an empty disposable loopback replica set on port 27018. Set AGE_IDENTITY to the private key file path and run node scripts/staging-backup.mjs restore-local with the archive path. Check reported counts against the source, validate sample records and indexes, and dispose of the isolated environment. Schedule backups only with approved encrypted storage, retention and recovery ownership. Cloudinary assets need separate recovery arrangements.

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
