import { randomUUID } from "node:crypto";
import { logSafeError } from "./safeErrors.js";

const UNSAFE_KEY_NAMES = new Set(["__proto__", "prototype", "constructor"]);
const MAX_INPUT_DEPTH = 32;

export function assignRequestId(req, res, next) {
  const requestId = randomUUID();
  res.locals.requestId = requestId;
  res.setHeader("X-Request-ID", requestId);
  return next();
}

function hasUnsafeKeys(value, depth = 0) {
  if (depth > MAX_INPUT_DEPTH) return true;
  if (value === null || typeof value !== "object") return false;
  if (!Array.isArray(value)) {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return true;
  }

  for (const key of Object.keys(value)) {
    if (
      UNSAFE_KEY_NAMES.has(key) ||
      key.startsWith("$") ||
      key.includes(".") ||
      hasUnsafeKeys(value[key], depth + 1)
    ) {
      return true;
    }
  }
  return false;
}

export function rejectUnsafeRequestInput(req, res, next) {
  try {
    if (hasUnsafeKeys(req.body) || hasUnsafeKeys(req.query)) {
      return res.status(400).json({
        success: false,
        code: "INVALID_INPUT",
        message: "Request contains unsupported input keys.",
        requestId: res.locals?.requestId,
      });
    }
  } catch (error) {
    logSafeError(req, error, "request_input_inspection_failed");
    return res.status(400).json({
      success: false,
      code: "INVALID_INPUT",
      message: "Request input could not be validated.",
      requestId: res.locals?.requestId,
    });
  }
  return next();
}

export function requireOnlyFields(value, allowedFields) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.keys(value).every((key) => allowedFields.has(key));
}

export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (
    email.length === 0 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return null;
  }
  return email;
}

export function requestErrorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const requestId = res.locals?.requestId;
  const status = error?.type === "entity.too.large" || error?.code === "LIMIT_FILE_SIZE"
    ? 413
    : error?.type === "entity.parse.failed" || error?.name === "SyntaxError"
      ? 400
      : Number.isInteger(error?.status) && error.status >= 400 && error.status < 500
        ? error.status
        : 500;
  const response = {
    success: false,
    code: status === 413 ? "REQUEST_TOO_LARGE"
      : status === 415 ? "UNSUPPORTED_MEDIA_TYPE"
        : status === 400 ? "INVALID_REQUEST"
          : status === 500 ? "INTERNAL_ERROR"
            : "REQUEST_REJECTED",
    message: status === 413
      ? "Request payload exceeds the allowed size."
      : status === 415
        ? "Uploaded file type is not supported."
      : status === 400
        ? "Request could not be parsed or validated."
        : status < 500
          ? "Request could not be accepted."
          : "Request could not be completed.",
    requestId,
  };

  logSafeError(req, error, "http_request_failed");
  return res.status(status).json(response);
}
