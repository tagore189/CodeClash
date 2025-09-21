import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";

dotenv.config();

const router = express.Router();

const generateToken = (id, role) => {
	const secret = process.env.JWT_SECRET || "dev_secret_change_me";
	return jwt.sign({ id, role }, secret, { expiresIn: "1d" });
};

// Google OAuth setup
const oauth2Client = new OAuth2Client(
	process.env.GOOGLE_CLIENT_ID || '1028377250048-se9g6dt0jp9c1l1ti8bhsb9cvthve4vk.apps.googleusercontent.com',
	process.env.GOOGLE_CLIENT_SECRET || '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',
	process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5173/auth/callback'
);

const generateGoogleAuthUrl = (userType = 'participant') => {
	const authUrl = oauth2Client.generateAuthUrl({
		access_type: 'offline',
		scope: [
			'https://www.googleapis.com/auth/userinfo.email',
			'https://www.googleapis.com/auth/userinfo.profile'
		],
		state: userType,
		include_granted_scopes: true
	});
	return authUrl;
};

const verifyGoogleToken = async (code) => {
	try {
		const { tokens } = await oauth2Client.getToken(code);
		oauth2Client.setCredentials(tokens);
		
		const ticket = await oauth2Client.verifyIdToken({
			idToken: tokens.id_token,
			audience: process.env.GOOGLE_CLIENT_ID || '1028377250048-se9g6dt0jp9c1l1ti8bhsb9cvthve4vk.apps.googleusercontent.com',
		});
		
		const payload = ticket.getPayload();
		
		return {
			googleId: payload.sub,
			email: payload.email,
			name: payload.name,
			picture: payload.picture,
			emailVerified: payload.email_verified
		};
	} catch (error) {
		console.error('Google token verification error:', error);
		throw new Error('Invalid Google authentication token');
	}
};

router.post("/signup", async (req, res) => {
	const { email, password, userType } = req.body;
	if (!email || !password || !userType) {
		return res.status(400).json({ message: "All fields required" });
	}
	try {
		const existing = await User.findOne({ email });
		if (existing) {
			return res.status(400).json({ 
				message: `Email already registered as ${existing.role}. Please login instead or use a different email.` 
			});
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
		const user = await User.findOne({ email });
		if (!user) {
			return res.status(400).json({
				message: `No account found with this email. Please signup first.`,
			});
		}
		
		// Check if user is trying to login with different role
		if (user.role !== userType) {
			return res.status(400).json({
				message: `This email is registered as ${user.role}, but you're trying to login as ${userType}. Please use the correct login page.`,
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

// Google OAuth routes
router.get("/google", (req, res) => {
	const { userType } = req.query;
	
	if (!userType || !["host", "participant"].includes(userType)) {
		return res.status(400).json({ 
			message: "userType is required and must be 'host' or 'participant'" 
		});
	}

	try {
		const authUrl = generateGoogleAuthUrl(userType);
		res.json({ authUrl });
	} catch (error) {
		console.error("Google auth URL generation error:", error);
		res.status(500).json({ message: "Failed to generate Google auth URL" });
	}
});

router.post("/google/callback", async (req, res) => {
	const { code, userType } = req.body;

	if (!code || !userType) {
		return res.status(400).json({ 
			message: "Authorization code and userType are required" 
		});
	}

	try {
		const googleUser = await verifyGoogleToken(code);
		
		if (!googleUser.emailVerified) {
			return res.status(400).json({ 
				message: "Google email not verified" 
			});
		}

		let user = await User.findOne({ 
			$or: [
				{ email: googleUser.email },
				{ googleId: googleUser.googleId }
			]
		});

		if (user) {
			if (!user.googleId) {
				user.googleId = googleUser.googleId;
				user.authProvider = "google";
				user.profile.fullName = googleUser.name;
				user.profile.avatar = googleUser.picture;
				await user.save();
			}
			
			if (user.role !== userType) {
				return res.status(400).json({ 
					message: `Account exists as ${user.role}, but you're trying to login as ${userType}` 
				});
			}
		} else {
			user = await User.create({
				email: googleUser.email,
				googleId: googleUser.googleId,
				authProvider: "google",
				role: userType,
				profile: {
					fullName: googleUser.name,
					avatar: googleUser.picture
				}
			});
		}

		const token = generateToken(user._id, user.role);
		const redirectUrl = user.role === "host" ? "/host" : "/prompt";

		return res.status(200).json({ 
			token, 
			redirect: redirectUrl,
			user: {
				id: user._id,
				email: user.email,
				role: user.role,
				profile: user.profile
			}
		});

	} catch (error) {
		console.error("Google OAuth callback error:", error);
		return res.status(500).json({ 
			message: "Google authentication failed" 
		});
	}
});

export default router;


