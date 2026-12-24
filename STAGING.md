# CodeClash staging pilot

Use `render.staging.yaml` on `fix/v2-release-audit`. The existing `render.yaml` still targets the production release branch. Keep the pilot on synthetic data. The proposed hostnames below must be confirmed in the Render dashboard.

## Provision the pilot

1. Use a dedicated Atlas Free cluster in Singapore if available and create a separate database user with readWrite on `codeclash_staging` only. Use a new project if your existing free cluster is in use. Never reuse a production URI.
2. In Render select New Blueprint, the CodeClash-Personal repository, the audit branch and `render.staging.yaml`. Review the plan for one Free Node web service and one static site. Cancel if a paid resource or an existing service change appears. Use manual Blueprint sync. Service auto-deploys are off.
3. Set the five prompted secrets in the web service only. For MONGO_URI, use Atlas's SRV connection string with percent-encoded credentials and the path /codeclash_staging before the query string. Generate JWT_SECRET locally with the following command and paste the output directly into Render. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET from a staging Cloudinary product environment. Never put secrets in chat, Git or frontend build variables.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

4. Allow only the web service's outbound IP ranges in the Atlas project. If the service must exist before the ranges are shown, retry the first deploy after configuring the allowlist. Keep inbound proxy trust separate. Verify the request IP used by rate limiting before admitting multiple users behind a proxy.
5. Verify the assigned origins. If a name differs, replace every reference to that origin in the staging Blueprint, including the static response header, then sync and rebuild both services. The app startup check requires CORS_ORIGINS to equal RENDER_EXTERNAL_URL. The runner contains only its own static files. No application secrets belong there.
6. Start with password authentication. For optional OAuth, configure each provider with a separate staging client ID and secret and the verified app origin followed by /auth/google/callback or /auth/github/callback. Set the matching GOOGLE_REDIRECT_URI or GITHUB_REDIRECT_URI alongside that provider's credentials.

## Verify before sharing

From the repository root, substitute the confirmed origins and run with Node 24.

```sh
node Backend/unified/scripts/verify-staging.mjs https://codeclash-stage-189-yco2.onrender.com https://codeclash-runner-189-yco2.onrender.com
```

This read-only check covers health, authentication mode, disabled Product Arena, API routing, a frontend deep link, bundle delivery and enforced preview policies. Then verify live login/logout, isolated preview execution, signed image upload/delete, draft recovery, host grading and WebSocket reconnect with synthetic accounts. Check HTTPS redirects, proxy behavior, database indexes, usage quotas and an encrypted restore to a separate database before inviting participants. A local rehearsal cannot establish hosted capacity.

If verification fails, keep the pilot closed. Roll back both services to the same previously verified staging revision or suspend the pilot if there is none. Preserve the database and do not run migrations. Monitor free quotas and avoid enabling paid upgrades.

[Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Render Free](https://render.com/docs/free) · [Atlas limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) · [Cloudinary plans](https://cloudinary.com/pricing)

## Participant and battle pilot

- Open the avatar menu for progress, submitted files, saved challenges and achievements. Challenge ranks use current grades with tied scores sharing a rank. Activity uses UTC days. Drafts count toward entered contests only.
- Hosts can set a future reveal when creating a challenge. Keep titles spoiler-free. The public list omits the instructions, files and reference URL before reveal. An already shared public image URL remains accessible. The deadline runs from the reveal time.
- Hosts publish a title, a task with grading criteria, difficulty and duration in Battle Arena. Each task can serve multiple rooms. Use fresh tasks for ranked rounds. Closing a task stops new room creation. Existing rounds can finish.
- Participants can share a private code or match with another waiting participant on the same task. Invitations expire after ten minutes. Players have two minutes to confirm readiness and a five-second countdown. Status refreshes through polling. The editor accepts one HTML document with inline styles and scripts. Keep the editor open until submission is acknowledged.
- A host reviews both entries after both submit or time expires. Only the publishing host can finalize. A missing entry scores zero. Ranked games start from 1000 with a K factor of 32. Private games and rounds without entries have no rating impact. The lobby shows up to 60 rooms, prioritizing unfinished rounds.
- Finish grading and close open battles before retiring a host. Historical contests and entries retain their references. Removing a host does not reassign grading rights.
- Administration requires a new passkey assertion bound to the deletion target and exact email confirmation. Account access ends immediately. Recover through Users within 30 days. Cleanup runs on server startup and hourly while running, in batches of 50. It deletes the account, profile and sessions, attempts uploaded avatar cleanup and replaces the legacy submission display name. Contest records, source, grades, battle history, contact messages and backups are retained. This operation does not erase personal details embedded in user-authored content.

## Host-free private battles

Participants can create an unranked room directly from Battle Arena. Share the six-character code or copy the invitation link. Link recipients must choose Join battle. Codes expire after ten minutes and joining reserves the two seats for a two-minute ready check. Both players must confirm before the five-second countdown. The host-published modes still use their original grading and 12-character invite flow.

The server chooses one of four built-in tasks for each difficulty, with five static HTML/CSS checks worth 20 points each. It parses the submitted document without executing scripts or fetching resources, and retains check results instead of private source. Preview runs on the existing isolated origin. Visual appearance and script behavior are outside this scoring system. Results appear after both submissions or at the deadline, with missing entries worth zero. Rematches reserve the other seat for the original opponent and select a different task.

For local verification use a disposable MongoDB replica set on loopback port 27018, build the frontend, then run `node Backend/unified/scripts/verify-private-battle.mjs`. The check uses two temporary participant accounts, a unique database and a loopback server on port 5173. Set `CHROMIUM_PATH` if the browser is installed outside Playwright.
