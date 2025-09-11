const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

const connectProfileDB = async () => {
  try {
    const conn = await mongoose.createConnection(process.env.PROFILE_DB_URI);
    console.log("✅ Connected to profileDB");
    return conn;
  } catch (err) {
    console.error("❌ Error connecting to profileDB:", err.message);
    process.exit(1);
  }
};

const connectContactDB = async () => {
  try {
    const conn = await mongoose.createConnection(process.env.CONTACT_DB_URI);
    console.log("✅ Connected to contactDB");
    return conn;
  } catch (err) {
    console.error("❌ Error connecting to contactDB:", err.message);
    process.exit(1);
  }
};

module.exports = { connectProfileDB, connectContactDB };
