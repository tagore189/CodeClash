import mongoose from "mongoose";

export default function validateChallengeId(req, res, next) {
	if (!mongoose.isObjectIdOrHexString(req.params?.id)) {
		return res.status(400).json({
			success: false,
			message: "Invalid challenge identifier",
		});
	}
	return next();
}
