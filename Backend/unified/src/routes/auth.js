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

// GitHub OAuth setup helpers
const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';
const GITHUB_REDIRECT_URI = process.env.GITHUB_REDIRECT_URI || 'http://localhost:5173/auth/github/callback';

const generateGithubAuthUrl = (userType = 'participant') => {
    const params = new URLSearchParams({
        client_id: GITHUB_CLIENT_ID,
        redirect_uri: GITHUB_REDIRECT_URI,
        scope: 'read:user user:email',
        state: userType
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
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

// GitHub OAuth routes
router.get('/github', (req, res) => {
    const { userType } = req.query;
    if (!userType || !['host', 'participant'].includes(userType)) {
        return res.status(400).json({
            message: "userType is required and must be 'host' or 'participant'"
        });
    }
    if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) {
        return res.status(500).json({ message: 'GitHub OAuth is not configured' });
    }
    try {
        const authUrl = generateGithubAuthUrl(userType);
        return res.json({ authUrl });
    } catch (err) {
        console.error('GitHub auth URL generation error:', err);
        return res.status(500).json({ message: 'Failed to generate GitHub auth URL' });
    }
});

router.post('/github/callback', async (req, res) => {
    const { code, userType } = req.body;
    if (!code || !userType) {
        return res.status(400).json({ message: 'Authorization code and userType are required' });
    }
    if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) {
        return res.status(500).json({ message: 'GitHub OAuth is not configured' });
    }
    try {
        // Exchange code for access token
        const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
                client_id: GITHUB_CLIENT_ID,
                client_secret: GITHUB_CLIENT_SECRET,
                code,
                redirect_uri: GITHUB_REDIRECT_URI
            })
        });
        const tokenData = await tokenRes.json();
        if (!tokenRes.ok || !tokenData.access_token) {
            console.error('GitHub token exchange failed:', tokenData);
            return res.status(400).json({ message: 'GitHub token exchange failed' });
        }
        const accessToken = tokenData.access_token;

        // Fetch user info
        const userRes = await fetch('https://api.github.com/user', {
            headers: { 'Authorization': `Bearer ${accessToken}`, 'Accept': 'application/vnd.github+json', 'User-Agent': 'codeclash-app' }
        });
        const ghUser = await userRes.json();
        if (!userRes.ok) {
            console.error('GitHub user fetch failed:', ghUser);
            return res.status(400).json({ message: 'Failed to fetch GitHub user' });
        }

        // Email may be null; fetch emails
        let email = ghUser.email;
        if (!email) {
            const emailsRes = await fetch('https://api.github.com/user/emails', {
                headers: { 'Authorization': `Bearer ${accessToken}`, 'Accept': 'application/vnd.github+json', 'User-Agent': 'codeclash-app' }
            });
            if (emailsRes.ok) {
                const emails = await emailsRes.json();
                const primary = emails.find(e => e.primary && e.verified) || emails.find(e => e.verified);
                email = primary?.email || null;
            }
        }

        if (!email) {
            return res.status(400).json({ message: 'No verified email found in GitHub account' });
        }

        let user = await User.findOne({
            $or: [
                { email },
                { githubId: String(ghUser.id) }
            ]
        });

        if (user) {
            // Link GitHub if not linked
            if (!user.githubId) {
                user.githubId = String(ghUser.id);
                user.authProvider = 'github';
                user.profile.fullName = user.profile.fullName || ghUser.name || ghUser.login;
                user.profile.avatar = user.profile.avatar || ghUser.avatar_url;
                await user.save();
            }
            if (user.role !== userType) {
                return res.status(400).json({ message: `Account exists as ${user.role}, but you're trying to login as ${userType}` });
            }
        } else {
            user = await User.create({
                email,
                githubId: String(ghUser.id),
                authProvider: 'github',
                role: userType,
                profile: {
                    fullName: ghUser.name || ghUser.login,
                    avatar: ghUser.avatar_url
                }
            });
        }

        const token = generateToken(user._id, user.role);
        const redirectUrl = user.role === 'host' ? '/host' : '/prompt';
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
    } catch (err) {
        console.error('GitHub OAuth callback error:', err);
        return res.status(500).json({ message: 'GitHub authentication failed' });
    }
});

export default router;


