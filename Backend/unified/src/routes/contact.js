import express from "express";
import Contact from "../models/Contact.js";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import { validateContactBody } from "../middleware/inputValidation.js";
import { respondWithInternalError } from "../middleware/safeErrors.js";

const router = express.Router();

// Submit message
router.post("/", async (req, res) => {
  try {
    const validationError = validateContactBody(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    const { name, email, message, subject, phone } = req.body;
    const newContact = new Contact({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      message: message.trim(),
      subject: subject?.trim(),
      phone: phone?.trim(),
    });
    await newContact.save();
    res.status(201).json({ message: "Message submitted successfully" });
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to submit contact message.",
      clientErrorMessage: "Invalid contact data.",
      field: "error",
    });
  }
});

// Get all contact messages (admin only)
router.get("/", authenticateToken, requireRole("host"), async (req, res) => {
  try {
    const contacts = await Contact.find().sort({ createdAt: -1 }).limit(500);
    res.json(contacts);
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to list contact messages.",
      field: "error",
    });
  }
});

export default router;
