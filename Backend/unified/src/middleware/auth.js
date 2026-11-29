import mongoose from "mongoose";
import User from "../models/User.js";
import { verifyToken } from "../security/jwt.js";

export function createAuthenticateToken({
	findUserById = (id) => User.findById(id),
	verifyJwt = verifyToken,
} = {}) {
	return async function authenticateToken(req, res, next) {
		const authorization = req.headers?.authorization;
		const match = typeof authorization === "string"
			? authorization.match(/^Bearer\s+(\S+)$/i)
			: null;

		if (!match) {
			return res.status(401).json({ message: "Authentication required" });
		}

		let decoded;
		try {
			decoded = verifyJwt(match[1]);
		} catch {
			return res.status(401).json({ message: "Invalid authentication token" });
		}

		if (!decoded || typeof decoded.id !== "string" || !mongoose.isValidObjectId(decoded.id)) {
			return res.status(401).json({ message: "Invalid authentication token" });
		}

		try {
			const user = await findUserById(decoded.id);
			if (!user) {
				return res.status(401).json({ message: "Authentication required" });
			}
			req.user = user;
			return next();
		} catch {
			return res.status(500).json({ message: "Unable to verify account access" });
		}
	};
}

export const authenticateToken = createAuthenticateToken();

export function requireRole(role) {
	return (req, res, next) => {
		if (!req.user) {
			return res.status(401).json({ message: "Authentication required" });
		}
		if (req.user.role !== role) {
			return res.status(403).json({ message: "Insufficient permissions" });
		}
		return next();
	};
}

export function requireResourceOwner({
	loadResource,
	idParam = "id",
	ownerField = "user",
	allowUnowned = false,
}) {
	return async (req, res, next) => {
		if (!req.user) {
			return res.status(401).json({ message: "Authentication required" });
		}

		let resource;
		try {
			resource = await loadResource(req.params?.[idParam], req);
		} catch (error) {
			if (error?.name === "CastError") {
				return res.status(400).json({ message: "Invalid resource identifier" });
			}
			return res.status(500).json({ message: "Unable to verify resource access" });
		}

		if (!resource) {
			return res.status(404).json({ message: "Resource not found" });
		}

		const owner = resource[ownerField];
		if (owner == null && allowUnowned) {
			req.resource = resource;
			return next();
		}

		const ownerId = owner?._id ?? owner;
		if (ownerId == null || String(ownerId) !== String(req.user._id)) {
			return res.status(403).json({ message: "Resource access denied" });
		}

		req.resource = resource;
		return next();
	};
}
