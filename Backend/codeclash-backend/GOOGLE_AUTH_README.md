# Google OAuth Authentication Integration

This backend now supports Google OAuth authentication alongside the existing local authentication system.

## Setup

1. **Environment Variables**: Create a `.env` file in the `Backend/codeclash-backend` directory with the following variables:

```env
# Database
MONGO_URI=mongodb://127.0.0.1:27017/codeclash

# JWT Secret
JWT_SECRET=your_jwt_secret_key_change_this_in_production

# Google OAuth Configuration
GOOGLE_CLIENT_ID=1028377250048-se9g6dt0jp9c1l1ti8bhsb9cvthve4vk.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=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
GOOGLE_REDIRECT_URI=http://localhost:5173/auth/callback
GOOGLE_PROJECT_ID=myauthapp-469910

# Server Configuration
PORT=5004
NODE_ENV=development
```

2. **Install Dependencies**: Run `npm install` to install the new Google OAuth dependencies.

## API Endpoints

### Google Authentication

#### 1. Get Google OAuth URL
```
GET /auth/google?userType=participant
GET /auth/google?userType=host
```

**Response:**
```json
{
  "authUrl": "https://accounts.google.com/o/oauth2/auth?..."
}
```

#### 2. Handle Google OAuth Callback
```
POST /auth/google/callback
Content-Type: application/json

{
  "code": "authorization_code_from_google",
  "userType": "participant" // or "host"
}
```

**Response:**
```json
{
  "token": "jwt_token",
  "redirect": "/prompt", // or "/host"
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "role": "participant",
    "profile": {
      "fullName": "User Name",
      "avatar": "https://profile-picture-url"
    }
  }
}
```

#### 3. Get User Profile (Protected Route)
```
GET /auth/profile
Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "message": "Profile retrieved successfully",
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "role": "participant",
    "authProvider": "google",
    "profile": {
      "fullName": "User Name",
      "avatar": "https://profile-picture-url"
    }
  }
}
```

## Frontend Integration

### 1. Initiate Google Login

```javascript
// Get Google OAuth URL
const response = await fetch(`http://localhost:5004/auth/google?userType=participant`);
const { authUrl } = await response.json();

// Redirect user to Google
window.location.href = authUrl;
```

### 2. Handle OAuth Callback

```javascript
// Extract code from URL (after Google redirect)
const urlParams = new URLSearchParams(window.location.search);
const code = urlParams.get('code');

if (code) {
  // Send code to backend
  const response = await fetch('http://localhost:5004/auth/google/callback', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      code: code,
      userType: 'participant' // or 'host'
    })
  });

  const data = await response.json();
  
  if (data.token) {
    // Store token and redirect
    localStorage.setItem('token', data.token);
    window.location.href = data.redirect;
  }
}
```

### 3. Make Authenticated Requests

```javascript
// Include token in requests
const token = localStorage.getItem('token');

const response = await fetch('http://localhost:5004/auth/profile', {
  headers: {
    'Authorization': `Bearer ${token}`
  }
});
```

## User Model Changes

The User model now includes:

- `googleId`: Google user ID (optional)
- `authProvider`: Either "local" or "google"
- `profile.avatar`: Google profile picture URL
- `password`: Now optional (only required for local auth)

## Features

1. **Unified Authentication**: Both local and Google auth users use the same JWT tokens
2. **Role-based Access**: Supports both "host" and "participant" roles
3. **Account Linking**: Existing local users can link their Google accounts
4. **Profile Integration**: Automatically populates profile data from Google
5. **Secure Token Verification**: JWT tokens work for both authentication methods

## Testing

1. Start the server: `npm start`
2. Test Google auth URL: `GET http://localhost:5004/auth/google?userType=participant`
3. Use the returned URL to test the OAuth flow
4. Verify token works: `GET http://localhost:5004/auth/profile` with Bearer token

## Notes

- The system maintains backward compatibility with existing local authentication
- Google OAuth users don't need passwords
- All users (local or Google) get the same JWT token format
- The same middleware and protected routes work for both authentication methods









