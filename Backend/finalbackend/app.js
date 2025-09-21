const express = require("express");
const cors = require("cors");
const { connectCodeClashDB } = require("./config/db");

const app = express();
app.use(cors());
app.use(express.json());

// Connect to CodeClash database
connectCodeClashDB();

// Load routes
const profileRoutes = require("./routes/profile");
const contactRoutes = require("./routes/contact");

// Register routes
app.use("/api/profile", profileRoutes);
app.use("/api/contact", contactRoutes);

// Health check endpoint
app.get("/", (req, res) => {
  res.json({ 
    status: "ok", 
    services: ["profile", "contact"], 
    database: "codeclash",
    timestamp: new Date() 
  });
});

module.exports = app;
