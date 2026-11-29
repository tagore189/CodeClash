import mongoose from "mongoose";

const productEnrollmentSchema = new mongoose.Schema(
	{
		challenge: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "ProductChallenge",
			required: true,
		},
		participant: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
		},
		status: {
			type: String,
			enum: ["enrolled", "withdrawn", "completed"],
			default: "enrolled",
			required: true,
		},
		enrolledAt: { type: Date, default: Date.now, required: true },
	},
	{ timestamps: true }
);

productEnrollmentSchema.index({ challenge: 1, participant: 1 }, { unique: true });
productEnrollmentSchema.index({ participant: 1, enrolledAt: -1 });

export default mongoose.model("ProductEnrollment", productEnrollmentSchema);
