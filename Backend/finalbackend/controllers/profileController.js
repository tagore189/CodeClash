// controllers/profileController.js

// In-memory profile data object
let profileData = {
  name: "Hasmitha Kotha",
  email: "hasmitha@example.com",
  phone: "+91 9876543210",
  imageUrl: "https://i.imgur.com/your-profile-image.jpg"
};

const getProfile = (req, res) => {
  console.log("GET /api/profile called");
  res.json(profileData);
};

const updateProfile = (req, res) => {
  console.log("PUT /api/profile called with data:", req.body);

  // Update the profileData object with data sent in request body
  profileData = { ...profileData, ...req.body };

  res.json({
    message: "Profile updated successfully",
    profileData
  });
};

module.exports = { getProfile, updateProfile };
