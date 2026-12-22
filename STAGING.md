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
