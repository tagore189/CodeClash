const express = require("express");
const { connectProfileDB, connectContactDB } = require("./config/db");

const app = express();
app.use(express.json());

(async () => {
  // Connect to databases
  const profileConn = await connectProfileDB();
  const contactConn = await connectContactDB();

  // Load models
  const Profile = require("./models/Profile")(profileConn);
  const Contact = require("./models/Contact")(contactConn);

  // Load routes
  const profileRoutes = require("./routes/profile")(Profile);
  const contactRoutes = require("./routes/contact")(Contact);

  // Register routes
  app.use("/api/profile", profileRoutes);
  app.use("/api/contact", contactRoutes);
})();

module.exports = app;
