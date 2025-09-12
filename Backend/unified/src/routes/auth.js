import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import User from "../models/User.js";

dotenv.config();

const router = express.Router();

const generateToken = (id, role) => {
	const secret = process.env.JWT_SECRET || "dev_secret_change_me";
	return jwt.sign({ id, role }, secret, { expiresIn: "1d" });
};

router.post("/signup", async (req, res) => {
	const { email, password, userType } = req.body;
	if (!email || !password || !userType) {
		return res.status(400).json({ message: "All fields required" });
	}
	try {
		const existing = await User.findOne({ email });
		if (existing) {
			return res.status(400).json({ message: "Email already registered." });
		}
		const hashed = await bcrypt.hash(password, 10);
		const user = await User.create({ email, password: hashed, role: userType });
		const token = generateToken(user._id, user.role);
		const redirect = user.role === "host" ? "/host" : "/prompt";
		return res.status(201).json({ token, redirect });
	} catch (err) {
		console.error("Unified signup error:", err);
		return res.status(500).json({ message: "Server error during signup." });
	}
});

router.post("/login", async (req, res) => {
	const { email, password, userType } = req.body;
	if (!email || !password || !userType) {
		return res.status(400).json({ message: "All fields required" });
	}
	try {
		const user = await User.findOne({ email, role: userType });
		if (!user) {
			return res.status(400).json({
				message: `No ${userType} account found with this email. Please signup first.`,
			});
		}
		const ok = await bcrypt.compare(password, user.password);
		if (!ok) {
			return res.status(400).json({ message: "Invalid credentials." });
		}
		const token = generateToken(user._id, user.role);
		const redirect = user.role === "host" ? "/host" : "/prompt";
		return res.status(200).json({ token, redirect });
	} catch (err) {
		console.error("Unified login error:", err);
		return res.status(500).json({ message: "Server error during login." });
	}
});

export default router;


