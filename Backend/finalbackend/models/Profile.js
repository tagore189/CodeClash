const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const profileSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true },
    bio: { type: String, maxlength: 2000 },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    privateAccount: { type: Boolean, default: false },
    avatar: { type: String },
  },
  { timestamps: true }
);

// Hash password before saving
profileSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

module.exports = (connection) => {
  return connection.model("Profile", profileSchema);
};
