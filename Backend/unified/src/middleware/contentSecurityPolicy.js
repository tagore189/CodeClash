const trustedImageOrigins = [
  "'self'",
  "data:",
  "blob:",
  "https://res.cloudinary.com",
  "https://lh3.googleusercontent.com",
  "https://avatars.githubusercontent.com",
];

export function buildProductionContentSecurityPolicy({ previewOrigin }) {
  let parsedPreviewOrigin;
  try {
    parsedPreviewOrigin = new URL(previewOrigin);
  } catch {
    throw new Error("A valid executable preview origin is required for production CSP");
  }
  if (
    parsedPreviewOrigin.protocol !== "https:" ||
    parsedPreviewOrigin.origin !== previewOrigin ||
    ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsedPreviewOrigin.hostname.toLowerCase())
  ) {
    throw new Error("Production CSP requires an exact non-loopback HTTPS preview origin");
  }

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    `frame-src ${parsedPreviewOrigin.origin}`,
    "form-action 'self'",
    "script-src 'self'",
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    "font-src 'self' data: https://fonts.gstatic.com",
    `img-src ${trustedImageOrigins.join(" ")}`,
    "connect-src 'self' wss:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

export function productionContentSecurityPolicy({ previewOrigin } = {}) {
  const value = buildProductionContentSecurityPolicy({ previewOrigin });
  return (_req, res, next) => {
    res.setHeader("Content-Security-Policy", value);
    return next();
  };
}
