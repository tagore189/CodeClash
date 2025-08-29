import Host from "../models/Host.js";
import bcrypt from "bcryptjs";

// Host signup
export const registerHost = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check if user already exists
    const existingHost = await Host.findOne({ email });
    if (existingHost) {
      return res.status(400).json({ message: "Host already exists" });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Save new host
    const newHost = new Host({ email, password: hashedPassword });
    await newHost.save();

    res.status(201).json({ message: "Host registered successfully" });
  } catch (error) {
    console.error("Error in registerHost:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Host login
export const loginHost = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find host
    const host = await Host.findOne({ email });
    if (!host) {
      return res.status(404).json({ message: "Host not found" });
    }

    // Compare password
    const isMatch = await bcrypt.compare(password, host.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    res.status(200).json({ message: "Host login successful" });
  } catch (error) {
    console.error("Error in loginHost:", error);
    res.status(500).json({ message: "Server error" });
  }
};
