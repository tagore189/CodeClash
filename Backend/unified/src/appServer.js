import arenaRouter from "./routes/arena.js";
import {locked} from "./services/reveal.js";
import progressRouter from "./routes/progress.js";
import { submissionSources } from "./services/submissionSources.js";
import { validateLegacySubmissionBody } from "./middleware/inputValidation.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import path from "path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { createServer } from "http";
import { Server } from "socket.io";
import { verifyToken } from "./security/jwt.js";
import { isSafeHttpMethod, validateRequestOrigin } from "./security/csrf.js";
import { createSessionCookieUtilities } from "./security/sessionCookies.js";
import { lookupSession as lookupDefaultSession } from "./security/sessionService.js";
import { socketSessionRegistry } from "./security/socketSessionRegistry.js";
import {
  clientIpKey,
  createRateLimiter,
  normalizedAccountKey,
  requestAccountKey,
  shutdownRateLimitStores,
} from "./middleware/rateLimit.js";
import {
  assignRequestId,
  rejectUnsafeRequestInput,
  requestErrorHandler,
} from "./middleware/requestSecurity.js";
import { logSafeError } from "./middleware/safeErrors.js";
import { productionContentSecurityPolicy } from "./middleware/contentSecurityPolicy.js";
import { isAccountActive } from "./security/account.js";

import challengesRouter from "./routes/challenges.js";
import submissionsRouter from "./routes/submissions.js";
import leaderboardRouter from "./routes/leaderboard.js";
import authRouter from "./routes/auth.js";
import { adminRouter } from "./routes/admin.js";
import User from "./models/User.js";
import Challenge from "./models/Challenge.js";
import Submission from "./models/Submission.js";
import profileRouter from "./routes/profile.js";
import contactRouter from "./routes/contact.js";
import ProductChallenge from "./modules/productArena/models/ProductChallenge.js";
import ProductEnrollment from "./modules/productArena/models/ProductEnrollment.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const MAX_CHALLENGE_ID_LENGTH = 128;
export const MAX_CODE_LENGTH = 100000;
export const MAX_LEVEL_LENGTH = 50;
export const MAX_PREVIEW_HTML_LENGTH = 500000;
export const DEFAULT_SOCKET_RATE_LIMIT_MAX = 30;
export const DEFAULT_SOCKET_RATE_LIMIT_WINDOW_MS = 10000;
export const MAX_PROTECTED_BROADCAST_RECIPIENTS = 16;
export const DEFAULT_SOCKET_REVALIDATION_TIMEOUT_MS = 5000;
export const DEFAULT_SHUTDOWN_TIMEOUT_MS = 15000;

export function validateSocketOrigin(socketOrHandshake, allowedOrigins, {
  isProduction = false,
  allowMissingLegacy = true,
  cookieMode = false,
} = {}) {
  const headers = socketOrHandshake?.headers || socketOrHandshake?.request?.headers || {};
  const origin = headers.origin;

  if (origin === undefined || origin === null) {
    const referer = headers.referer;
    if (referer !== undefined && referer !== null && referer !== "") {
      if (
        typeof referer !== "string" ||
        referer.length > 2048 ||
        referer !== referer.trim() ||
        referer.includes(",")
      ) {
        return false;
      }

      let refererUrl;
      try {
        refererUrl = new URL(referer);
      } catch {
        return false;
      }

      return (
        ["http:", "https:"].includes(refererUrl.protocol) &&
        !refererUrl.username &&
        !refererUrl.password &&
        !refererUrl.search &&
        !refererUrl.hash &&
        allowedOrigins.includes(refererUrl.origin)
      );
    }

    return !cookieMode && !isProduction && allowMissingLegacy;
  }
  if (typeof origin !== "string" || origin.trim() === "" || origin === "null") return false;
  if (origin !== origin.trim() || origin.includes(",")) return false;

  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.origin !== origin) return false;
  return allowedOrigins.includes(parsed.origin);
}

const CODE_UPDATE_ALLOWED_KEYS = new Set([
  "challengeId",
  "userId",
  "username",
  "sourceFiles",
  "htmlCode",
  "cssCode",
  "jsCode",
  "level",
]);

const PREVIEW_UPDATE_ALLOWED_KEYS = new Set([
  "challengeId",
  "userId",
  "username",
  "previewHtml",
]);

function isValidObjectIdString(value) {
  return typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
}

function resolveDisplayName(user, userId) {
  return user?.username || user?.profile?.fullName || user?.email?.split("@")[0] || `user_${userId}`;
}

function withAuthorizationTimeout(operation, timeoutMs, message) {
  let timeout;
  const timedOut = new Promise((_, reject) => {
    timeout = setTimeout(() => {
      const error = new Error(message);
      error.code = "SOCKET_AUTH_TIMEOUT";
      reject(error);
    }, timeoutMs);
  });
  return Promise.race([Promise.resolve().then(operation), timedOut])
    .finally(() => clearTimeout(timeout));
}

export function createUnifiedServer({
  config,
  dependencies = {},
} = {}) {
  const UserModel = dependencies.UserModel || User;
  const ChallengeModel = dependencies.ChallengeModel || Challenge;
  const SubmissionModel = dependencies.SubmissionModel || Submission;
  const ProductChallengeModel = dependencies.ProductChallengeModel || ProductChallenge;
  const ProductEnrollmentModel = dependencies.ProductEnrollmentModel || ProductEnrollment;
  const verifyJwt = dependencies.verifyJwt || verifyToken;
  const cookieMode = config?.httpSessionAuthEnabled === true;
  const sessionLookup = dependencies.lookupSession || lookupDefaultSession;
  const sessionCookies = dependencies.sessionCookies || (
    cookieMode && config?.sessionTtlSeconds
      ? createSessionCookieUtilities(config)
      : null
  );
  const socketRateLimitMax = dependencies.socketRateLimitMax ?? DEFAULT_SOCKET_RATE_LIMIT_MAX;
  const socketRateLimitWindowMs = dependencies.socketRateLimitWindowMs ?? DEFAULT_SOCKET_RATE_LIMIT_WINDOW_MS;
  const socketRevalidationIntervalMs = dependencies.socketRevalidationIntervalMs ?? 30000;
  const socketRevalidationTimeoutMs =
    dependencies.socketRevalidationTimeoutMs ?? DEFAULT_SOCKET_REVALIDATION_TIMEOUT_MS;
  const maxProtectedBroadcastRecipients =
    dependencies.maxProtectedBroadcastRecipients ?? MAX_PROTECTED_BROADCAST_RECIPIENTS;
  const shutdownTimeoutMs = dependencies.shutdownTimeoutMs ?? DEFAULT_SHUTDOWN_TIMEOUT_MS;
  const workerDrainTimeoutMs = dependencies.workerDrainTimeoutMs ?? Math.max(1000, shutdownTimeoutMs - 2000);
  const onExit = dependencies.onExit || ((code) => process.exit(code));
  const disconnectDatabase = dependencies.disconnectDatabase || (() => mongoose.disconnect());
  const mountRoutes = dependencies.mountRoutes ?? true;

  let _shuttingDown = false;
  let _shutdownPromise = null;
  let activeRequestCount = 0;
  let evaluationWorker = dependencies.evaluationWorker || null;

  function isShuttingDown() {
    return _shuttingDown;
  }

  function setEvaluationWorker(worker) {
    evaluationWorker = worker;
  }

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config?.trustedProxyCidrs || []);
  app.set("query parser", "simple");
  const server = createServer(app);
  const allowedOrigins = config?.corsOrigins || [];
  const io = new Server(server, {
    maxHttpBufferSize: 1_600_000, // 1.5 MB snapshot plus protocol envelope
    cors: {
      origin(origin, callback) {
        if (origin === undefined) {
          callback(null, !cookieMode && !config?.isProduction);
          return;
        }
        callback(null, validateSocketOrigin({ headers: { origin } }, allowedOrigins, {
          isProduction: config?.isProduction === true,
          allowMissingLegacy: !cookieMode,
          cookieMode,
        }));
      },
      methods: ["GET", "POST"],
    },
    allowRequest(req, callback) {
      if (!validateSocketOrigin({ headers: req.headers || {} }, allowedOrigins, {
        isProduction: config?.isProduction === true,
        allowMissingLegacy: !cookieMode,
        cookieMode,
      })) {
        callback("Origin validation failed", false);
        return;
      }
      callback(null, true);
    },
  });

  app.use(assignRequestId);
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false,
    crossOriginOpenerPolicy: false,
    strictTransportSecurity: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    frameguard: false,
  }));
  if (config?.isProduction) {
    app.use(productionContentSecurityPolicy({
      previewOrigin: config.executablePreviewOrigin,
    }));
  }
  app.use((req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    if (config?.isProduction) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000");
    }
    if (req.path.startsWith("/api/auth/")) {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Pragma", "no-cache");
    }
    return next();
  });
  app.use((req, res, next) => {
    const origin = req.headers?.origin;
    if (
      origin !== undefined &&
      (typeof origin !== "string" ||
        origin.length > 2048 ||
        origin !== origin.trim() ||
        origin.includes(",") ||
        !allowedOrigins.includes(origin))
    ) {
      return res.status(403).json({
        success: false,
        code: "ORIGIN_REJECTED",
        message: "Origin is not allowed.",
        requestId: res.locals?.requestId,
      });
    }
    return next();
  });
  app.use(cors({
    origin(origin, callback) {
      callback(null, typeof origin === "string" && allowedOrigins.includes(origin));
    },
    credentials: true,
  }));

  const rateLimiters = [];
  function addRateLimiter(options) {
    const limiter = createRateLimiter({
      ...options,
      storeType: config?.rateLimitStore,
    });
    rateLimiters.push(limiter);
    return limiter;
  }
  const apiRateLimiter = addRateLimiter({
    name: "api-ip",
    windowMs: config?.apiRateLimitWindowMs || 900000,
    limit: config?.apiRateLimitMaxRequests || 10000,
    keyGenerator: clientIpKey,
  });
  const loginRateLimiter = addRateLimiter({
    name: "login-account",
    windowMs: config?.loginRateLimitWindowMs || 900000,
    limit: config?.loginRateLimitMaxFailures || 10,
    keyGenerator: requestAccountKey,
    skipSuccessfulRequests: true,
  });
  const loginIpRateLimiter = addRateLimiter({
    name: "login-failures-ip",
    windowMs: config?.loginRateLimitWindowMs || 900000,
    limit: config?.loginIpRateLimitMaxFailures || 300,
    keyGenerator: clientIpKey,
    skipSuccessfulRequests: true,
  });
  const registrationRateLimiter = addRateLimiter({
    name: "registration-account",
    windowMs: config?.registrationRateLimitWindowMs || 3600000,
    limit: config?.registrationRateLimitMaxAttempts || 3,
    keyGenerator: requestAccountKey,
  });
  const registrationIpRateLimiter = addRateLimiter({
    name: "registration-ip",
    windowMs: config?.registrationRateLimitWindowMs || 3600000,
    limit: config?.registrationIpRateLimitMaxAttempts || 1200,
    keyGenerator: clientIpKey,
  });
  const oauthStartRateLimiter = addRateLimiter({
    name: "oauth-start-ip",
    windowMs: 600000,
    limit: 20,
    keyGenerator: clientIpKey,
  });
  const oauthCallbackRateLimiter = addRateLimiter({
    name: "oauth-callback-ip",
    windowMs: 600000,
    limit: 30,
    keyGenerator: clientIpKey,
  });
  const csrfRateLimiter = addRateLimiter({
    name: "csrf-ip",
    windowMs: 60000,
    limit: 120,
    keyGenerator: clientIpKey,
  });
  const contactEmailRateLimiter = addRateLimiter({
    name: "contact-email",
    windowMs: 3600000,
    limit: 3,
    keyGenerator: (req) => normalizedAccountKey(req.body?.email, clientIpKey(req)),
  });
  const contactIpRateLimiter = addRateLimiter({
    name: "contact-ip",
    windowMs: 3600000,
    limit: 300,
    keyGenerator: clientIpKey,
  });
  const uploadIpRateLimiter = addRateLimiter({
    name: "profile-upload-ip",
    windowMs: 3600000,
    limit: 30,
    keyGenerator: clientIpKey,
  });

  app.use("/api", apiRateLimiter);
  app.use(express.json({ limit: "2mb", strict: true }));
  app.use(rejectUnsafeRequestInput);

  app.use((req, res, next) => {
    if (!isSafeHttpMethod(req.method)) {
      if (!validateRequestOrigin(req, allowedOrigins, { allowMissing: config?.nodeEnv !== "production" })) {
        return res.status(403).json({ message: "Origin validation failed" });
      }
    }
    return next();
  });

  // Track active HTTP requests so shutdown can wait for in-flight requests to finish
  app.use((req, res, next) => {
    activeRequestCount += 1;
    let finished = false;
    const done = () => {
      if (!finished) {
        finished = true;
        activeRequestCount -= 1;
      }
    };
    res.on("finish", done);
    res.on("close", done);
    next();
  });

  // Reject new HTTP intake as soon as shutdown begins
  app.use((req, res, next) => {
    if (_shuttingDown) {
      res.setHeader("Connection", "close");
      return res.status(503).json({ message: "Server is shutting down" });
    }
    return next();
  });

  if (dependencies.extraRoutes) {
    dependencies.extraRoutes(app, { isShuttingDown });
  }

  if (mountRoutes) {
    const uploadsPath = path.join(__dirname, "../uploads");
    const frontendDistPath = dependencies.frontendDistPath ||
      path.resolve(__dirname, "../../../linking/CodeClash/dist");
    app.use("/uploads", express.static(uploadsPath));

    app.get("/healthz", (_req, res) => res.status(200).json({ status: "ok" }));

    app.get("/api/config/features", (_req, res) => {
      res.json({
        success: true,
        data: {
          googleEnabled: config?.googleOAuth?.enabled === true,
          githubEnabled: config?.githubOAuth?.enabled === true,
          productArenaEnabled: config?.productArenaEnabled === true,
          httpSessionAuthEnabled: cookieMode,
          authenticationMode: cookieMode ? "session-cookie" : "legacy-bearer",
          executablePreviewOrigin: config?.executablePreviewOrigin || null,
        },
      });
    });

    app.get("/api/auth/csrf", csrfRateLimiter);
    app.post("/api/auth/request-link", registrationIpRateLimiter, registrationRateLimiter);
    app.post("/api/auth/complete-link", loginIpRateLimiter);
    app.post("/api/auth/login", loginIpRateLimiter, loginRateLimiter);
    app.post("/api/auth/signup", registrationIpRateLimiter, registrationRateLimiter);
    app.post("/api/auth/google/callback", oauthCallbackRateLimiter);
    app.post("/api/auth/github/callback", oauthCallbackRateLimiter);
    app.post("/api/auth/google", oauthStartRateLimiter);
    app.post("/api/auth/github", oauthStartRateLimiter);
    app.post("/api/auth/github/link", oauthStartRateLimiter);
    app.post("/api/contact", contactIpRateLimiter, contactEmailRateLimiter);
    app.post("/api/profile/upload-profile-pic", uploadIpRateLimiter);
    app.use("/api/challenges", challengesRouter);
    app.use("/api/submissions", submissionsRouter);
    app.use("/api/leaderboard", leaderboardRouter);
    app.use("/api/auth", authRouter);
    app.use("/api/admin", adminRouter(io));
    app.use("/api/progress", progressRouter);
    app.use("/api/arena", arenaRouter);
    app.use("/api/profile", profileRouter);
    app.use("/api/contact", contactRouter);
    if (config?.productArenaEnabled === true) {
      let productArenaRouterPromise;
      app.use("/api/product-arena", (req, res, next) => {
        productArenaRouterPromise ||= import("./modules/productArena/routes/productArena.js");
        productArenaRouterPromise
          .then(({ default: productArenaRouter }) => productArenaRouter(req, res, next))
          .catch((error) => {
            logSafeError(req, error, "product_arena_route_initialization_failed");
            res.status(503).json({
              success: false,
              code: "FEATURE_UNAVAILABLE",
              message: "Product Arena is temporarily unavailable",
            });
          });
      });
    } else {
      app.use("/api/product-arena", (_req, res) => {
        res.status(404).json({
          success: false,
          code: "FEATURE_DISABLED",
          message: "Product Arena is unavailable",
        });
      });
    }

    if (existsSync(path.join(frontendDistPath, "index.html"))) {
      app.use(express.static(frontendDistPath, {
        index: false,
        fallthrough: true,
        setHeaders(res, filePath) {
          if (path.basename(filePath) === "index.html") {
            res.setHeader("Cache-Control", "no-cache");
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else {
            res.setHeader("Cache-Control", "public, max-age=3600");
          }
        },
      }));

      app.get("*", (req, res, next) => {
        if (
          req.path === "/api" || req.path.startsWith("/api/") ||
          req.path === "/socket.io" || req.path.startsWith("/socket.io/") ||
          req.path === "/uploads" || req.path.startsWith("/uploads/") ||
          req.path === "/healthz"
        ) return next();

        return res.sendFile(path.join(frontendDistPath, "index.html"));
      });
    }
  }

  app.use((req, res) => res.status(404).json({
    success: false,
    code: "NOT_FOUND",
    message: "Route not found.",
    requestId: res.locals?.requestId,
  }));
  app.use(requestErrorHandler);

  async function authenticateHandshake(socket) {
    if (_shuttingDown) {
      throw new Error("Server is shutting down");
    }

    if (!validateSocketOrigin(socket.handshake, allowedOrigins, {
      isProduction: config?.isProduction === true,
      allowMissingLegacy: !cookieMode,
      cookieMode,
    })) {
      throw new Error("Origin validation failed");
    }

    if (cookieMode) {
      if (!sessionCookies) {
        throw new Error("Session authentication unavailable");
      }
      let token;
      try {
        token = sessionCookies.read({ headers: socket.handshake?.headers || {} });
      } catch {
        throw new Error("Invalid session cookie");
      }
      if (!token) {
        throw new Error("Authentication required");
      }

      let result;
      try {
        result = await sessionLookup(token);
      } catch {
        throw new Error("Unable to verify session access");
      }
      if (!result?.session || !result?.user) {
        throw new Error("Authentication required");
      }
      if (!isAccountActive(result.user)) {
        throw new Error("Authentication required");
      }

      socket.data.userId = String(result.user._id);
      socket.data.role = result.user.role;
      socket.data.user = result.user;
      socket.data.authenticationMode = "session-cookie";
      socket.data.sessionIdHash = result.session.sessionIdHash;
      socket.data.sessionExpiresAt = result.session.expiresAt instanceof Date
        ? result.session.expiresAt
        : null;
      if (result.jwtExpiresAt instanceof Date) {
        socket.data.sessionExpiresAt = socket.data.sessionExpiresAt
          ? new Date(Math.min(socket.data.sessionExpiresAt.getTime(), result.jwtExpiresAt.getTime()))
          : result.jwtExpiresAt;
      }
      let postHandshakeLookup;
      try {
        postHandshakeLookup = await sessionLookup(token);
      } catch {
        throw new Error("Unable to verify session access");
      }
      if (
        !postHandshakeLookup?.session ||
        String(postHandshakeLookup.session.sessionIdHash) !== String(result.session.sessionIdHash)
      ) {
        throw new Error("Authentication required");
      }
      socketSessionRegistry.register(socket, {
        sessionIdHash: result.session.sessionIdHash,
        expiresAt: socket.data.sessionExpiresAt,
        revalidationIntervalMs: socketRevalidationIntervalMs,
        revalidationTimeoutMs: socketRevalidationTimeoutMs,
        revalidate: async (registeredSocket) => {
          const user = await revalidateSocketActor(registeredSocket);
          if (!user) return false;
          const challengeId = registeredSocket.data.challengeId;
          if (!challengeId) return true;
          const auth = await authorizeChallengeAccess(
            challengeId,
            String(user._id),
            user.role,
          );
          if (auth.error) {
            leaveChallengeRooms(registeredSocket);
            return false;
          }
          return true;
        },
      });
      return;
    }

    const token = socket.handshake?.auth?.token;
    if (!token || typeof token !== "string") {
      throw new Error("Authentication required");
    }

    let decoded;
    try {
      decoded = verifyJwt(token);
    } catch {
      throw new Error("Invalid authentication token");
    }

    if (!decoded || typeof decoded.id !== "string" || !mongoose.isValidObjectId(decoded.id)) {
      throw new Error("Invalid authentication token");
    }

    let user;
    try {
      user = await UserModel.findById(decoded.id);
    } catch {
      throw new Error("Unable to verify account access");
    }

    if (!isAccountActive(user, decoded)) {
      throw new Error("Authentication required");
    }

    socket.data.user = user;
    socket.data.userId = String(user._id);
    socket.data.role = user.role;
    socket.data.tokenDecoded = decoded;
    socket.data.authenticationMode = "legacy-bearer";
    socketSessionRegistry.register(socket, {
      sessionIdHash: `legacy:${socket.id}`,
      expiresAt: Number.isInteger(decoded.exp) ? new Date(decoded.exp * 1000) : null,
      revalidationIntervalMs: socketRevalidationIntervalMs,
      revalidationTimeoutMs: socketRevalidationTimeoutMs,
      revalidate: async (registeredSocket) => {
        const currentUser = await revalidateSocketActor(registeredSocket);
        if (!currentUser) return false;
        const challengeId = registeredSocket.data.challengeId;
        if (!challengeId) return true;
        const auth = await authorizeChallengeAccess(
          challengeId,
          String(currentUser._id),
          currentUser.role,
        );
        if (auth.error) {
          leaveChallengeRooms(registeredSocket);
          return false;
        }
        return true;
      },
    });
  }

  async function revalidateSocketActor(socket) {
    try {
      return await withAuthorizationTimeout(
        () => revalidateSocketActorWithoutTimeout(socket),
        socketRevalidationTimeoutMs,
        "Socket actor revalidation timed out",
      );
    } catch (error) {
      logSafeError(null, error, "socket_authorization_revalidation_failed");
      if (socket.connected !== false) {
        socket.emit("session-invalid", { message: "Unable to verify session authorization" });
        socket.disconnect(true);
      }
      return null;
    }
  }

  async function revalidateSocketActorWithoutTimeout(socket) {
    if (_shuttingDown) {
      socket.emit("error-message", { message: "Server is shutting down" });
      socket.disconnect(true);
      return null;
    }

    const tokenExpiresAt = socket.data.tokenDecoded?.exp;
    if (Number.isInteger(tokenExpiresAt) && tokenExpiresAt * 1000 <= Date.now()) {
      socket.emit("error-message", { message: "Authentication required" });
      socket.disconnect(true);
      return null;
    }

    if (socket.data.authenticationMode === "session-cookie") {
      let token;
      try {
        token = sessionCookies.read({ headers: socket.handshake?.headers || {} });
      } catch {
        socket.emit("error-message", { message: "Authentication required" });
        socket.disconnect(true);
        return null;
      }
      if (!token) {
        socket.emit("error-message", { message: "Authentication required" });
        socket.disconnect(true);
        return null;
      }
      if (Number.isInteger(tokenExpiresAt) && tokenExpiresAt * 1000 <= Date.now()) {
        socket.emit("error-message", { message: "Authentication required" });
        socket.disconnect(true);
        return null;
      }
      let result;
      try {
        result = await sessionLookup(token);
      } catch {
        socket.emit("error-message", { message: "Unable to verify session access" });
        socket.disconnect(true);
        return null;
      }
      if (
        !result?.session ||
        !result?.user ||
        !(result.session.expiresAt instanceof Date) ||
        result.session.expiresAt.getTime() <= Date.now() ||
        (result.jwtExpiresAt instanceof Date && result.jwtExpiresAt.getTime() <= Date.now()) ||
        !isAccountActive(result.user)
      ) {
        socket.emit("error-message", { message: "Authentication required" });
        socket.disconnect(true);
        return null;
      }
      if (String(result.session.sessionIdHash) !== String(socket.data.sessionIdHash)) {
        socket.emit("error-message", { message: "Authentication required" });
        socket.disconnect(true);
        return null;
      }
      socket.data.user = result.user;
      socket.data.role = result.user.role;
      socket.data.userId = String(result.user._id);
      socket.data.sessionExpiresAt = result.session.expiresAt instanceof Date
        ? result.session.expiresAt
        : null;
      if (result.jwtExpiresAt instanceof Date) {
        socket.data.sessionExpiresAt = socket.data.sessionExpiresAt
          ? new Date(Math.min(socket.data.sessionExpiresAt.getTime(), result.jwtExpiresAt.getTime()))
          : result.jwtExpiresAt;
      }
      return result.user;
    }

    let user;
    try {
      user = await UserModel.findById(socket.data.userId);
    } catch {
      socket.emit("error-message", { message: "Unable to verify account access" });
      socket.disconnect(true);
      return null;
    }

    if (!isAccountActive(user, socket.data.tokenDecoded)) {
      socket.emit("error-message", { message: "Authentication required" });
      socket.disconnect(true);
      return null;
    }

    socket.data.user = user;
    socket.data.role = user.role;
    return user;
  }

  async function authorizeChallengeAccess(challengeId, userId, role) {
    return withAuthorizationTimeout(async () => {
      const legacyChallenge = await ChallengeModel.findById(challengeId);
      if (legacyChallenge) {
        if(role==="participant" && locked(legacyChallenge)) return {error:"Challenge has not opened"};
        if (role === "host") {
          if (String(legacyChallenge.createdBy) !== userId) {
            return { error: "Not authorized for this challenge" };
          }
          return { kind: "legacy", challenge: legacyChallenge };
        }
        if (role === "participant") {
          return { kind: "legacy", challenge: legacyChallenge };
        }
        return { error: "Insufficient permissions" };
      }

      if (config?.productArenaEnabled === true) {
        const productChallenge = await ProductChallengeModel.findById(challengeId);
        if (productChallenge) {
          if (role === "host") {
            if (String(productChallenge.createdBy) !== userId) {
              return { error: "Not authorized for this challenge" };
            }
            return { kind: "product", challenge: productChallenge };
          }
          if (role === "participant") {
            if (productChallenge.status !== "published") {
              return { error: "Challenge is not available" };
            }
            const enrollment = await ProductEnrollmentModel.findOne({
              challenge: challengeId,
              participant: userId,
              status: "enrolled",
            });
            if (!enrollment) {
              return { error: "Not enrolled in this challenge" };
            }
            return { kind: "product", challenge: productChallenge, enrollment };
          }
          return { error: "Insufficient permissions" };
        }
      }

      return { error: "Challenge not found" };
    }, socketRevalidationTimeoutMs, "Challenge authorization timed out");
  }

  function leaveChallengeRooms(socket) {
    for (const room of socket.rooms) {
      if (room.startsWith("challenge-")) {
        socket.leave(room);
      }
    }
    socket.data.challengeId = null;
    socket.data.challengeKind = null;
  }

  async function emitAuthorizedHostBroadcast(challengeId, challengeKind, event, payload) {
    const room = `challenge-${challengeId}:hosts`;
    const socketIds = io.sockets.adapter.rooms.get(room);
    if (!socketIds?.size) return;
    if (socketIds.size > maxProtectedBroadcastRecipients) {
      console.error(JSON.stringify({
        event: "socket_protected_broadcast_recipient_limit",
        recipientCount: socketIds.size,
        limit: maxProtectedBroadcastRecipients,
      }));
      return;
    }

    const authorizations = new Map();
    await Promise.all([...socketIds].map(async (socketId) => {
      const recipient = io.sockets.sockets.get(socketId);
      if (
        !recipient ||
        !recipient.connected ||
        recipient.data.challengeId !== challengeId ||
        !recipient.rooms.has(room)
      ) {
        return;
      }

      try {
        await withAuthorizationTimeout(async () => {
          const user = await revalidateSocketActor(recipient);
          if (!user || !recipient.connected) {
            recipient.disconnect(true);
            return;
          }
          if (user.role !== "host") {
            leaveChallengeRooms(recipient);
            return;
          }

          const userId = String(user._id);
          let authorization = authorizations.get(userId);
          if (!authorization) {
            authorization = authorizeChallengeAccess(challengeId, userId, user.role);
            authorizations.set(userId, authorization);
          }
          const access = await authorization;
          if (
            !recipient.connected ||
            access.error ||
            access.kind !== challengeKind ||
            String(access.challenge?.createdBy) !== userId
          ) {
            leaveChallengeRooms(recipient);
            return;
          }

          recipient.emit(event, payload);
        }, socketRevalidationTimeoutMs, "Protected broadcast authorization timed out");
      } catch (error) {
        logSafeError(null, error, "socket_protected_broadcast_authorization_failed");
        recipient.disconnect(true);
      }
    }));
  }

  function checkRateLimit(socket) {
    const now = Date.now();
    if (!Array.isArray(socket.data.rateTimestamps)) {
      socket.data.rateTimestamps = [];
    }
    const windowStart = now - socketRateLimitWindowMs;
    socket.data.rateTimestamps = socket.data.rateTimestamps.filter((ts) => ts > windowStart);
    if (socket.data.rateTimestamps.length >= socketRateLimitMax) {
      return false;
    }
    socket.data.rateTimestamps.push(now);
    return true;
  }

  io.use(async (socket, next) => {
    try {
      await authenticateHandshake(socket);
      return next();
    } catch (error) {
      return next(new Error(error.message || "Authentication required"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("join-challenge", async (challengeId) => {
      const user = await revalidateSocketActor(socket);
      if (!user) return;

      if (!isValidObjectIdString(challengeId) || challengeId.length > MAX_CHALLENGE_ID_LENGTH) {
        socket.emit("error-message", { message: "Invalid challenge identifier" });
        return;
      }

      try {
        const userId = String(user._id);
        const auth = await authorizeChallengeAccess(challengeId, userId, user.role);
        if (auth.error) {
          leaveChallengeRooms(socket);
          socket.emit("error-message", { message: auth.error });
          return;
        }

        // Leave any previous challenge rooms before joining the new one
        leaveChallengeRooms(socket);

        if (user.role === "host") {
          socket.join(`challenge-${challengeId}:hosts`);
        } else {
          socket.join(`challenge-${challengeId}:participant:${userId}`);
        }
        socket.data.challengeId = challengeId;
        socket.data.challengeKind = auth.kind;
      } catch {
        socket.emit("error-message", { message: "Unable to join challenge room" });
      }
    });

    socket.on("code-update", async (data, acknowledge) => {
      const user = await revalidateSocketActor(socket);
      if (!user) return;

      if (!checkRateLimit(socket)) {
        socket.emit("error-message", { message: "Rate limit exceeded" });
        return;
      }

      if (!data || typeof data !== "object" || Array.isArray(data)) {
        socket.emit("error-message", { message: "Invalid code update payload" });
        return;
      }

      for (const key of Object.keys(data)) {
        if (!CODE_UPDATE_ALLOWED_KEYS.has(key)) {
          socket.emit("error-message", { message: "Invalid code update payload" });
          return;
        }
      }

      const { challengeId, level = "Beginner", sourceFiles } = data;
      if (sourceFiles !== undefined) {
        const error = validateLegacySubmissionBody({ contestId: challengeId, sourceFiles, level });
        if (error || ["htmlCode", "cssCode", "jsCode"].some(key => Object.hasOwn(data, key))) {
          socket.emit("error-message", { message: error || "Conflicting code fields" });
          return;
        }
      }
      const { htmlCode, cssCode, jsCode } = submissionSources(data);
      if (!isValidObjectIdString(challengeId) || challengeId.length > MAX_CHALLENGE_ID_LENGTH) {
        socket.emit("error-message", { message: "Invalid challenge identifier" });
        return;
      }

      if (typeof htmlCode !== "string" || typeof cssCode !== "string" || typeof jsCode !== "string" || typeof level !== "string") {
        socket.emit("error-message", { message: "Invalid code update payload" });
        return;
      }

      if (
        htmlCode.length > MAX_CODE_LENGTH
        || cssCode.length > MAX_CODE_LENGTH
        || jsCode.length > MAX_CODE_LENGTH
        || level.length > MAX_LEVEL_LENGTH
      ) {
        socket.emit("error-message", { message: "Payload exceeds maximum allowed size" });
        return;
      }

      if (user.role !== "participant") {
        socket.emit("error-message", { message: "Only participants can submit code updates" });
        return;
      }

      const userId = String(user._id);
      const privateRoom = `challenge-${challengeId}:participant:${userId}`;
      if (socket.data.challengeId !== challengeId || !socket.rooms.has(privateRoom)) {
        socket.emit("error-message", { message: "Join the challenge room before sending updates" });
        return;
      }

      try {
        const auth = await authorizeChallengeAccess(challengeId, userId, user.role);
        if (auth.error) {
          leaveChallengeRooms(socket);
          socket.emit("error-message", { message: auth.error });
          return;
        }

        const existing = await SubmissionModel.findOne({ user: userId, contest: challengeId }, { status: 1 }, { lean: true });
        if (existing && existing.status !== "Draft") {
          socket.emit("error-message", { message: existing.status === "Submitted"
            ? "Submission is already finalized and cannot be modified"
            : "Unknown submission status. Contact the host." });
          return;
        }

        const username = resolveDisplayName(user, userId);

        // Only explicit drafts are writable. A concurrent insert is guarded by the unique index.
        const saved = await SubmissionModel.findOneAndUpdate(
          {
            user: userId, contest: challengeId, status: "Draft",
            // An older tab cannot silently erase additional files.
            ...(!sourceFiles && { sourceFiles: { $exists: false } }),
          },
          {
            username,
            ...(sourceFiles && { sourceFiles }),
            htmlCode,
            cssCode,
            jsCode,
            level,
            status: "Draft",
            $setOnInsert: {
              startedAt: new Date(),
            },
          },
          { upsert: true, returnDocument: "after" },
        );

        if (!saved) {
          socket.emit("error-message", { message: "Draft changed. Refresh before retrying." });
          return;
        }
        if (typeof acknowledge === "function") acknowledge({ saved: true });
        await emitAuthorizedHostBroadcast(challengeId, auth.kind, "participant-code-update", {
          userId,
          username,
          htmlCode,
          cssCode,
          jsCode,
          level,
          timestamp: new Date().toISOString(),
        });
      } catch {
        socket.emit("error-message", { message: "Unable to process code update" });
      }
    });

    socket.on("preview-update", async (data) => {
      const user = await revalidateSocketActor(socket);
      if (!user) return;

      if (!checkRateLimit(socket)) {
        socket.emit("error-message", { message: "Rate limit exceeded" });
        return;
      }

      if (!data || typeof data !== "object" || Array.isArray(data)) {
        socket.emit("error-message", { message: "Invalid preview update payload" });
        return;
      }

      for (const key of Object.keys(data)) {
        if (!PREVIEW_UPDATE_ALLOWED_KEYS.has(key)) {
          socket.emit("error-message", { message: "Invalid preview update payload" });
          return;
        }
      }

      const { challengeId, previewHtml = "" } = data;
      if (!isValidObjectIdString(challengeId) || challengeId.length > MAX_CHALLENGE_ID_LENGTH) {
        socket.emit("error-message", { message: "Invalid challenge identifier" });
        return;
      }

      if (typeof previewHtml !== "string") {
        socket.emit("error-message", { message: "Invalid preview update payload" });
        return;
      }

      if (previewHtml.length > MAX_PREVIEW_HTML_LENGTH) {
        socket.emit("error-message", { message: "Payload exceeds maximum allowed size" });
        return;
      }

      if (user.role !== "participant") {
        socket.emit("error-message", { message: "Only participants can submit preview updates" });
        return;
      }

      const userId = String(user._id);
      const privateRoom = `challenge-${challengeId}:participant:${userId}`;
      if (socket.data.challengeId !== challengeId || !socket.rooms.has(privateRoom)) {
        socket.emit("error-message", { message: "Join the challenge room before sending updates" });
        return;
      }

      try {
        const auth = await authorizeChallengeAccess(challengeId, userId, user.role);
        if (auth.error) {
          leaveChallengeRooms(socket);
          socket.emit("error-message", { message: auth.error });
          return;
        }

        const username = resolveDisplayName(user, userId);

        await emitAuthorizedHostBroadcast(challengeId, auth.kind, "participant-preview-update", {
          userId,
          username,
          previewHtml,
          timestamp: new Date().toISOString(),
        });
      } catch {
        socket.emit("error-message", { message: "Unable to process preview update" });
      }
    });

    socket.on("disconnect", () => {
      socketSessionRegistry.unregister(socket);
      leaveChallengeRooms(socket);
      socket.data.user = null;
      socket.data.userId = null;
      socket.data.role = null;
      socket.data.tokenDecoded = null;
      socket.data.rateTimestamps = null;
    });
  });

  function shutDown(signal) {
    if (_shutdownPromise) return _shutdownPromise;

    _shuttingDown = true;
    console.log(`Shutdown requested by ${signal}`);

    // Immediately pause worker polling/claiming so no new jobs are claimed during shutdown
    if (evaluationWorker && typeof evaluationWorker.pause === "function") {
      evaluationWorker.pause();
    }

    const timeoutHandle = setTimeout(() => {
      if (evaluationWorker && typeof evaluationWorker.pause === "function") {
        evaluationWorker.pause();
      }
      console.error("Shutdown timeout exceeded, forcing exit");
      onExit(1);
    }, shutdownTimeoutMs);

    _shutdownPromise = (async () => {
      let hadError = false;

      // 1. Wait for in-flight HTTP requests to finish so the 503 middleware can respond
      //    to new requests while the server stays listening.
      try {
        await new Promise((resolve) => {
          const check = () => {
            if (activeRequestCount === 0) {
              resolve();
            } else {
              setTimeout(check, 50);
            }
          };
          check();
        });
      } catch (err) {
        hadError = true;
        logSafeError(null, err, "shutdown_request_drain_failed");
      }

      // 2. Disconnect active sockets and close Socket.IO + HTTP server
      try {
        io.disconnectSockets(true);
        await new Promise((resolve, reject) => {
          io.close((err) => (err ? reject(err) : resolve()));
          if (typeof server.closeIdleConnections === "function") {
            server.closeIdleConnections();
          }
        });
      } catch (err) {
        hadError = true;
        logSafeError(null, err, "shutdown_server_close_failed");
      }

      // 3. Drain already-running worker jobs after HTTP intake has closed
      try {
        if (evaluationWorker) {
          if (typeof evaluationWorker.drain === "function") {
            await evaluationWorker.drain({ timeoutMs: workerDrainTimeoutMs });
          } else if (typeof evaluationWorker.stop === "function") {
            await evaluationWorker.stop();
          }
        }
      } catch (err) {
        hadError = true;
        logSafeError(null, err, "shutdown_worker_drain_failed");
      }

      // Mongoose 9 can retain a connection pool after Socket.IO and HTTP shutdown.
      try {
        await disconnectDatabase();
      } catch (err) {
        hadError = true;
        logSafeError(null, err, "database_disconnect_failed");
      }

      for (const limiter of rateLimiters) limiter.shutdown();
      shutdownRateLimitStores();
      clearTimeout(timeoutHandle);
      onExit(hadError ? 1 : 0);
    })();

    return _shutdownPromise;
  }

  return {
    app,
    server,
    io,
    shutDown,
    isShuttingDown,
    setEvaluationWorker,
  };
}
