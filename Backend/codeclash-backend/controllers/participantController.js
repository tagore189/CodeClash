import Participant from "../models/Participant.js";
import bcrypt from "bcryptjs";

// Participant signup
export const registerParticipant = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check if user already exists
    const existingParticipant = await Participant.findOne({ email });
    if (existingParticipant) {
      return res.status(400).json({ message: "Participant already exists" });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Save new participant
    const newParticipant = new Participant({ email, password: hashedPassword });
    await newParticipant.save();

    res.status(201).json({ message: "Participant registered successfully" });
  } catch (error) {
    console.error("Error in registerParticipant:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Participant login
export const loginParticipant = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find participant
    const participant = await Participant.findOne({ email });
    if (!participant) {
      return res.status(404).json({ message: "Participant not found" });
    }

    // Compare password
    const isMatch = await bcrypt.compare(password, participant.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    res.status(200).json({ message: "Participant login successful" });
  } catch (error) {
    console.error("Error in loginParticipant:", error);
    res.status(500).json({ message: "Server error" });
  }
};
