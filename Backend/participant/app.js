import express from "express";
import cors from "cors";
import challengeRoutes from "./routes/challengeRoutes.js";

const app = express();

app.use(cors());
app.use(express.json());

// ✅ Correct usage: router, not a string
app.use("/api/challenges", challengeRoutes);

export default app;
