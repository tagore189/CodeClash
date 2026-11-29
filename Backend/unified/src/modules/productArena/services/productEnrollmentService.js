import ProductChallenge from "../models/ProductChallenge.js";
import ProductEnrollment from "../models/ProductEnrollment.js";
import { withProductArenaTransaction } from "./productArenaTransaction.js";

export async function enrollParticipant(challengeId, participantId, transactionOptions) {
	return withProductArenaTransaction(async (session) => {
		const challenge = await ProductChallenge.coordinateEnrollment({
			id: challengeId,
			session,
		});
		if (!challenge) return null;

		const [enrollment] = await ProductEnrollment.create(
			[{ challenge: challengeId, participant: participantId }],
			{ session },
		);
		return enrollment;
	}, transactionOptions);
}

export async function listParticipantEnrollments(participantId) {
	return ProductEnrollment.find({ participant: participantId })
		.populate("challenge")
		.sort({ enrolledAt: -1 });
}
