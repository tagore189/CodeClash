# CodeClash Backend Integration

## Overview
The finalbackend has been successfully integrated with the unified backend to store contact and profile data in the CodeClash database.

## Changes Made

### 1. Database Configuration
- Updated `Backend/finalbackend/config/db.js` to connect to the CodeClash database instead of separate databases
- All data now stored in the `codeclash` MongoDB database

### 2. Model Updates
- **Contact Model**: Simplified to work with unified database
- **Profile Model**: Updated to link profiles to users via `userId` reference
- Added new fields: `socialLinks`, `skills`, `location`, `website`
- Removed password field (handled by User model)

### 3. Route Updates
- **Contact Routes**: 
  - `POST /api/contact` - Submit contact message
  - `GET /api/contact` - Get all contact messages
- **Profile Routes**:
  - `POST /api/profile` - Create/update profile (requires authentication)
  - `GET /api/profile/me` - Get current user's profile (requires authentication)
  - `GET /api/profile/:userId` - Get profile by user ID
  - `GET /api/profile` - Get all public profiles

### 4. Authentication
- Profile routes now require JWT authentication
- Users must be logged in to create/update their profile
- Contact routes are public (no authentication required)

## Running the Backend

### Option 1: Unified Backend (Recommended)
```bash
cd Backend/unified
npm install
npm start
```
This runs all services including profile and contact on port 5000.

### Option 2: Separate Final Backend
```bash
cd Backend/finalbackend
npm install
npm start
```
This runs only profile and contact services on port 5001.

## API Endpoints

### Contact API
- `POST /api/contact` - Submit contact message
- `GET /api/contact` - Get all contact messages

### Profile API
- `POST /api/profile` - Create/update profile (requires Bearer token)
- `GET /api/profile/me` - Get current user's profile (requires Bearer token)
- `GET /api/profile/:userId` - Get profile by user ID
- `GET /api/profile` - Get all public profiles

## Environment Variables
Make sure to set these environment variables:
```
MONGO_URI=mongodb://127.0.0.1:27017/codeclash
JWT_SECRET=your-secret-key
```

## Database Collections
- `contacts` - Stores contact form submissions
- `profiles` - Stores user profiles linked to users
- `users` - Stores user authentication data

## Frontend Integration
The frontend can now use the unified backend endpoints:
- Contact form: `POST http://localhost:5000/api/contact`
- Profile management: `POST/GET http://localhost:5000/api/profile`
- Authentication: `POST/GET http://localhost:5000/api/auth`
