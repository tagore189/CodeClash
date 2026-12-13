# CodeClash-Personal Development Handoff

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

## Current Safeguards

- `HTTP_SESSION_AUTH_ENABLED=false`
- `PRODUCT_ARENA_ENABLED=false`
- Production cookie authentication remains rejected.
- Do not enable cookie authentication or Product Arena without the later approved phase.

## Verified Results

- Backend: 240 passed, 0 failed, 0 cancelled, 0 skipped.
- Frontend Node tests: 27 passed, 0 failed.
- Frontend build: passed.
- Frontend lint: passed.
- Backend and frontend production/full audits: zero vulnerabilities.
- Disposable MongoDB migration/session integration: passed.
- Real Socket.IO MongoDB integration: passed.
- `git diff --check`: passed.

## Browser Status

An earlier validation attempt showed a blank React root. A later strict-port Vite launch and browser reload rendered the login page successfully. Full authenticated browser flows, host/participant real-time flows, and cookie logout browser automation remain unfinished.

## Unfinished Work

- Complete browser registration/login smoke tests in bearer and cookie modes.
- Complete browser participant and host real-time editor monitoring.
- Complete browser refresh, reconnect, revoked-session, and logout flows.
- Investigate and document the maximum production stale-authorization window.
- Do not begin Phase 3B.4.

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

Complete the remaining browser validation for Phase 3B.3: verify bearer and prepared cookie login, refresh, challenge room join, realtime host/participant updates, reconnect, logout, and revoked-session rejection.
