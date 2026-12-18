import mongoose from "mongoose";

const contactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 120 },
    email: { type: String, required: true, maxlength: 254 },
    message: { type: String, required: true, maxlength: 5000 },
    subject: { type: String, maxlength: 200 },
    phone: { type: String, maxlength: 32 },
  },
  { timestamps: true }
);

export default mongoose.model("Contact", contactSchema);
