# Profile Testing Guide

## ✅ Fixed Issues

### 1. Profile Data Storage
- **Problem**: Profile data was not being saved to the database
- **Solution**: Updated ProfileSettings.jsx to make actual API calls to save profile data
- **Result**: Profile data now properly saves to the `codeclash` database

### 2. User Authentication Linking
- **Problem**: Profile data was not linked to logged-in users
- **Solution**: 
  - Updated Profile model to use `userId` reference to User model
  - Added JWT authentication middleware to profile routes
  - Profile creation/updates now require valid authentication token
- **Result**: Each profile is now properly linked to a specific user

### 3. Enhanced Profile Features
- **Added Fields**: avatar, social links (GitHub, LinkedIn, Twitter), skills, location, website
- **Privacy Control**: Users can set their profile as private/public
- **Data Loading**: Profile form loads existing data when user visits the page

## 🧪 Testing the Profile System

### Backend Testing (API Endpoints)

1. **Start the Unified Backend**:
   ```bash
   cd Backend/unified
   npm start
   ```

2. **Test Contact Endpoint** (No auth required):
   ```bash
   curl -X POST http://localhost:5000/api/contact \
     -H "Content-Type: application/json" \
     -d '{"name":"Test User","email":"test@example.com","message":"Test message"}'
   ```

3. **Test Profile Endpoints**:
   ```bash
   # Get all profiles (no auth required)
   curl -X GET http://localhost:5000/api/profile
   
   # Create/update profile (requires auth)
   curl -X POST http://localhost:5000/api/profile \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer YOUR_JWT_TOKEN" \
     -d '{"username":"testuser","bio":"Test bio"}'
   ```

### Frontend Testing

1. **Start the Frontend**:
   ```bash
   cd linking/CodeClash
   npm start
   ```

2. **Test Profile Creation**:
   - Log in to the application
   - Navigate to Profile Settings
   - Fill out the profile form with:
     - Username (required)
     - Bio
     - Avatar URL
     - Location
     - Website
     - Skills (comma-separated)
     - Social links
   - Click "Save Changes"
   - Verify success message appears

3. **Test Profile Loading**:
   - Refresh the page
   - Verify that previously saved data loads in the form

## 📊 Database Collections

### Contacts Collection
```json
{
  "_id": "ObjectId",
  "name": "String",
  "email": "String", 
  "message": "String",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### Profiles Collection
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId (ref: User)",
  "username": "String",
  "bio": "String",
  "privateAccount": "Boolean",
  "avatar": "String",
  "socialLinks": {
    "github": "String",
    "linkedin": "String", 
    "twitter": "String"
  },
  "skills": ["String"],
  "location": "String",
  "website": "String",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

## 🔧 API Endpoints

### Contact API
- `POST /api/contact` - Submit contact message (public)
- `GET /api/contact` - Get all contact messages (admin)

### Profile API
- `POST /api/profile` - Create/update profile (requires auth)
- `GET /api/profile/me` - Get current user's profile (requires auth)
- `GET /api/profile/:userId` - Get profile by user ID (public)
- `GET /api/profile` - Get all public profiles (public)

## 🚀 How to Run

### Option 1: Unified Backend (Recommended)
```bash
cd Backend/unified
npm install
npm start
# Runs on http://localhost:5000
```

### Option 2: Separate Final Backend
```bash
cd Backend/finalbackend
npm install
npm start
# Runs on http://localhost:5001
```

## ✅ Verification Steps

1. **Contact Data**: Submit a contact form and check MongoDB for new document in `contacts` collection
2. **Profile Data**: Create a profile and check MongoDB for new document in `profiles` collection
3. **User Linking**: Verify that profile documents have valid `userId` references
4. **Authentication**: Verify that profile creation requires valid JWT token
5. **Data Persistence**: Refresh profile page and verify data loads correctly

The profile system is now fully functional and properly integrated with user authentication!
