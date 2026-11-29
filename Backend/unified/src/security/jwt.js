import jwt from "jsonwebtoken";
import { getConfig } from "../config.js";

export function createJwtService(secret) {
  return {
    sign(id, role) {
      return jwt.sign(
        { id, role },
        secret,
        { algorithm: "HS256", expiresIn: "1d" },
      );
    },
    verify(token) {
      return jwt.verify(token, secret, { algorithms: ["HS256"] });
    },
  };
}

function getJwtService() {
  return createJwtService(getConfig().jwtSecret);
}

export function signToken(id, role) {
  return getJwtService().sign(id, role);
}

export function verifyToken(token) {
  return getJwtService().verify(token);
}
