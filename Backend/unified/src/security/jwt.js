import jwt from "jsonwebtoken";
import { getConfig } from "../config.js";

export const SESSION_TOKEN_ISSUER = "codeclash-api";
export const SESSION_TOKEN_AUDIENCE = "codeclash-web-session";

export function createJwtService(secret) {
  return {
    sign(id, role, tokenVersion) {
      const payload = { id, role };
      if (Number.isSafeInteger(tokenVersion) && tokenVersion >= 0) {
        payload.tokenVersion = tokenVersion;
      }
      return jwt.sign(
        payload,
        secret,
        { algorithm: "HS256", expiresIn: "1d" },
      );
    },
    verify(token) {
      return jwt.verify(token, secret, { algorithms: ["HS256"] });
    },
  };
}

export function createSessionJwtService(secret) {
  return {
    sign({ userId, sessionId, issuedAt, expiresAt }) {
      const issuedAtSeconds = Math.floor(issuedAt.getTime() / 1000);
      const expiresAtSeconds = Math.floor(expiresAt.getTime() / 1000);
      if (expiresAtSeconds <= issuedAtSeconds) {
        throw new RangeError("Session expiration must be after its creation time");
      }

      return jwt.sign(
        { purpose: "session", iat: issuedAtSeconds, exp: expiresAtSeconds },
        secret,
        {
          algorithm: "HS256",
          issuer: SESSION_TOKEN_ISSUER,
          audience: SESSION_TOKEN_AUDIENCE,
          subject: String(userId),
          jwtid: sessionId,
        },
      );
    },
    verify(token, { clockTimestamp = Math.floor(Date.now() / 1000) } = {}) {
      return jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer: SESSION_TOKEN_ISSUER,
        audience: SESSION_TOKEN_AUDIENCE,
        clockTimestamp,
      });
    },
  };
}

function getJwtService() {
  return createJwtService(getConfig().jwtSecret);
}

export function signToken(id, role, tokenVersion) {
  return getJwtService().sign(id, role, tokenVersion);
}

export function verifyToken(token) {
  return getJwtService().verify(token);
}
