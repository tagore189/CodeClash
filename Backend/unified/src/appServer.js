import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { createServer } from "http";
import { Server } from "socket.io";
import { verifyToken } from "./security/jwt.js";
import { isSafeHttpMethod, validateRequestOrigin } from "./security/csrf.js";
import { createSessionCookieUtilities } from "./security/sessionCookies.js";
import { lookupSession as lookupDefaultSession } from "./security/sessionService.js";
import { socketSessionRegistry } from "./security/socketSessionRegistry.js";

import challengesRouter from "./routes/challenges.js";
import submissionsRouter from "./routes/submissions.js";
import leaderboardRouter from "./routes/leaderboard.js";
import authRouter from "./routes/auth.js";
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
export const DEFAULT_SHUTDOWN_TIMEOUT_MS = 15000;

export function validateSocketOrigin(socketOrHandshake, allowedOrigins, {
  isProduction = false,
  allowMissingLegacy = true,
  cookieMode = false,
} = {}) {
  const headers = socketOrHandshake?.headers || socketOrHandshake?.request?.headers || {};
  const origin = headers.origin;

  if (origin === undefined || origin === null) {
    if (cookieMode || isProduction || !allowMissingLegacy) return false;
    return true;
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

function isAccountActive(user, decoded) {
  if (!user) return false;
  if (user.disabled === true || user.isActive === false || user.status === "disabled" || user.status === "suspended") {
    return false;
  }
  if (decoded && decoded.tokenVersion !== undefined && user.tokenVersion !== undefined && decoded.tokenVersion !== user.tokenVersion) {
    return false;
  }
  return true;
}

function resolveDisplayName(user, userId) {
  return user?.username || user?.profile?.fullName || user?.email?.split("@")[0] || `user_${userId}`;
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
  const server = createServer(app);
  const allowedOrigins = config?.corsOrigins || [];
  const io = new Server(server, {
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
      const origin = req.headers?.origin;
      if (!validateSocketOrigin({ headers: { origin } }, allowedOrigins, {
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

  app.use(cors({
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.includes(origin));
    },
    credentials: true,
  }));
  app.use(express.json());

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
    app.use("/uploads", express.static(uploadsPath));

    app.get("/", (_req, res) => {
      res.json({
        status: "ok",
        services: ["auth", "challenges", "submissions", "leaderboard", "profile", "contact"],
        database: "codeclash",
        ts: new Date(),
      });
    });

    app.get("/api/config/features", (_req, res) => {
      res.json({
        success: true,
        data: {
          productArenaEnabled: config?.productArenaEnabled === true,
          httpSessionAuthEnabled: cookieMode,
          authenticationMode: cookieMode ? "session-cookie" : "legacy-bearer",
        },
      });
    });

    app.use("/api/challenges", challengesRouter);
    app.use("/api/submissions", submissionsRouter);
    app.use("/api/leaderboard", leaderboardRouter);
    app.use("/api/auth", authRouter);
    app.use("/api/profile", profileRouter);
    app.use("/api/contact", contactRouter);
    if (config?.productArenaEnabled === true) {
      let productArenaRouterPromise;
      app.use("/api/product-arena", (req, res, next) => {
        productArenaRouterPromise ||= import("./modules/productArena/routes/productArena.js");
        productArenaRouterPromise
          .then(({ default: productArenaRouter }) => productArenaRouter(req, res, next))
          .catch((error) => {
            console.error("Product Arena route initialization failed:", error.message);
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
  }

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
    if (_shuttingDown) {
      socket.emit("error-message", { message: "Server is shutting down" });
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
      let result;
      try {
        result = await sessionLookup(token);
      } catch {
        socket.emit("error-message", { message: "Unable to verify session access" });
        socket.disconnect(true);
        return null;
      }
      if (!result?.session || !result?.user || !isAccountActive(result.user)) {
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
    // 1. Check legacy compiler Challenge first
    const legacyChallenge = await ChallengeModel.findById(challengeId);
    if (legacyChallenge) {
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

    // 2. Check Product Arena challenge only when the feature is enabled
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

    socket.on("code-update", async (data) => {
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

      const { challengeId, htmlCode = "", cssCode = "", jsCode = "", level = "Beginner" } = data;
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

        const existing = await SubmissionModel.findOne({ user: userId, contest: challengeId });
        if (existing && existing.status === "Submitted") {
          socket.emit("error-message", { message: "Submission is already finalized and cannot be modified" });
          return;
        }

        const username = resolveDisplayName(user, userId);

        // Atomically ensure we never overwrite a Submitted record
        await SubmissionModel.findOneAndUpdate(
          { user: userId, contest: challengeId, status: { $ne: "Submitted" } },
          {
            username,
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

        // Broadcast ONLY to authorized hosts monitoring this challenge
        io.to(`challenge-${challengeId}:hosts`).emit("participant-code-update", {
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

        // Broadcast ONLY to authorized hosts monitoring this challenge
        io.to(`challenge-${challengeId}:hosts`).emit("participant-preview-update", {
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
        console.error("Waiting for in-flight requests error:", err?.message);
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
        console.error("Server close error during shutdown:", err?.message);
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
        console.error("Worker drain error during shutdown:", err?.message);
      }

      // Mongoose 9 can retain a connection pool after Socket.IO and HTTP shutdown.
      try {
        await disconnectDatabase();
      } catch (err) {
        hadError = true;
        console.error("Database disconnect error during shutdown:", err?.message);
      }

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