import mongoose from "mongoose";

export class ProductArenaTransactionsUnavailableError extends Error {
	constructor() {
		super("Product Arena multi-document operations require MongoDB transactions on a replica set or mongos");
		this.name = "ProductArenaTransactionsUnavailableError";
	}
}

function isTransactionUnsupported(error) {
	const message = error?.message || "";
	return /transaction numbers are only allowed on a replica set member or mongos|transactions? (?:are|is) not supported|transaction support is not available/i.test(message);
}

export async function withProductArenaTransaction(
	operation,
	{ startSession = () => mongoose.startSession() } = {},
) {
	let session;
	try {
		session = await startSession();
		if (!session || typeof session.withTransaction !== "function") {
			throw new ProductArenaTransactionsUnavailableError();
		}

		let result;
		await session.withTransaction(async () => {
			result = await operation(session);
			return result;
		});
		return result;
	} catch (error) {
		if (error instanceof ProductArenaTransactionsUnavailableError) throw error;
		if (isTransactionUnsupported(error)) {
			throw new ProductArenaTransactionsUnavailableError();
		}
		throw error;
	} finally {
		if (session && typeof session.endSession === "function") {
			await session.endSession();
		}
	}
}
