# CodeClash executable preview runner

The runner must use an origin separate from the authenticated CodeClash app. It accepts only messages from the exact build-time `PREVIEW_PARENT_ORIGIN`. Participant documents run in a nested `sandbox="allow-scripts"` frame under a CSP that denies network connections, forms, popups, and top navigation.

For local development, build with the app's exact origin and serve on loopback port 4174:

```powershell
$env:PREVIEW_PARENT_ORIGIN = 'http://127.0.0.1:5173'
npm run build
npm run serve
```

Set backend `EXECUTABLE_PREVIEW_ORIGIN=http://127.0.0.1:4174` for local development. In production, build with the exact HTTPS app origin, set the backend to the exact HTTPS runner origin, and publish only `dist/` to a separate static host. Production build validation rejects non-HTTPS parent origins except loopback used for local tests.

Do not place credentials, user sessions, API tokens, or application storage on the runner origin. The runner's CSP intentionally blocks external resources and network calls from participant code. Static hosting must preserve the generated `_headers` file and its Content-Security-Policy header.

The browser sandbox does not provide a hard CPU or memory quota. A participant infinite loop can make a tab or browser process unresponsive; reset/reload is a recovery attempt, not a guaranteed resource limit. This remains a pilot risk.
