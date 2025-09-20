// config/googleOAuth.js
import { OAuth2Client } from 'google-auth-library';

// Google OAuth configuration
export const googleOAuthConfig = {
  clientId: process.env.GOOGLE_CLIENT_ID || '1028377250048-se9g6dt0jp9c1l1ti8bhsb9cvthve4vk.apps.googleusercontent.com',
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || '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',
  redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5173/auth/callback',
  projectId: process.env.GOOGLE_PROJECT_ID || 'myauthapp-469910'
};

// Create OAuth2Client instance
export const oauth2Client = new OAuth2Client(
  googleOAuthConfig.clientId,
  googleOAuthConfig.clientSecret,
  googleOAuthConfig.redirectUri
);

// Generate Google OAuth URL
export const generateGoogleAuthUrl = (userType = 'participant') => {
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile'
    ],
    state: userType, // Pass userType as state parameter
    include_granted_scopes: true
  });
  
  return authUrl;
};

// Verify Google OAuth token
export const verifyGoogleToken = async (code) => {
  try {
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);
    
    const ticket = await oauth2Client.verifyIdToken({
      idToken: tokens.id_token,
      audience: googleOAuthConfig.clientId,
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