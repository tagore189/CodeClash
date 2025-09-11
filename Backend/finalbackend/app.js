import express from "express";
import { connectProfileDB, connectContactDB } from "./config/db.js";

const app = express();
app.use(express.json());

(async () => {
  // Connect to databases
  const profileConn = await connectProfileDB();
  const contactConn = await connectContactDB();

  // Load models
  const { default: ProfileFactory } = await import("./models/Profile.js");
  const { default: ContactFactory } = await import("./models/Contact.js");
  const Profile = ProfileFactory(profileConn);
  const Contact = ContactFactory(contactConn);

  // Load routes
  const { default: profileRoutesFactory } = await import("./routes/profile.js");
  const { default: contactRoutesFactory } = await import("./routes/contact.js");
  const profileRoutes = profileRoutesFactory(Profile);
  const contactRoutes = contactRoutesFactory(Contact);

  // Register routes
  app.use("/api/profile", profileRoutes);
  app.use("/api/contact", contactRoutes);
})();

export default app;
