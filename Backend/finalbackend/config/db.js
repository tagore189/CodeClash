const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

const connectCodeClashDB = async () => {
  try {
    const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/codeclash";
    const conn = await mongoose.connect(MONGO_URI);
    console.log("✅ Connected to CodeClash database");
    return conn;
  } catch (err) {
    console.error("❌ Error connecting to CodeClash database:", err.message);
    process.exit(1);
  }
};

module.exports = { connectCodeClashDB };
