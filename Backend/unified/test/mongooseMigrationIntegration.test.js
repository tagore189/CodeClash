import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import User from "../src/models/User.js";
import Challenge from "../src/models/Challenge.js";
import Submission from "../src/models/Submission.js";
import Profile from "../src/models/Profile.js";
import OAuthTransaction from "../src/models/OAuthTransaction.js";
import Contact from "../src/models/Contact.js";
import ProductChallenge from "../src/modules/productArena/models/ProductChallenge.js";
import ProductEnrollment from "../src/modules/productArena/models/ProductEnrollment.js";
import ProductSubmission from "../src/modules/productArena/models/ProductSubmission.js";
import ProductEvaluation from "../src/modules/productArena/models/ProductEvaluation.js";
import EvaluationJob from "../src/modules/productArena/models/EvaluationJob.js";
import { withProductArenaTransaction } from "../src/modules/productArena/services/productArenaTransaction.js";

const databaseName = `codeclash_migration_${process.pid}_${Date.now()}`;
const mongoUri = process.env.CODECLASH_INTEGRATION_MONGO_URI
	|| `mongodb://127.0.0.1:27018/${databaseName}?directConnection=true&replicaSet=rs0`;

test("Mongoose 9 real database migration integration", async (t) => {
	await mongoose.connect(mongoUri, { dbName: databaseName });

	t.after(async () => {
		await mongoose.connection.dropDatabase();
		await mongoose.disconnect();
	});

	await Promise.all([
		User.syncIndexes(),
		Challenge.syncIndexes(),
		Submission.syncIndexes(),
		Profile.syncIndexes(),
		OAuthTransaction.syncIndexes(),
		Contact.syncIndexes(),
		ProductChallenge.syncIndexes(),
		ProductEnrollment.syncIndexes(),
		ProductSubmission.syncIndexes(),
		ProductEvaluation.syncIndexes(),
		EvaluationJob.syncIndexes(),
	]);

	const passwordHash = await bcrypt.hash("isolated-test-password", 4);
	const host = await User.create({
		username: "migration_host",
		email: "migration-host@example.test",
		password: passwordHash,
		role: "host",
	});
	const participant = await User.create({
		username: "migration_participant",
		email: "migration-participant@example.test",
		password: passwordHash,
		role: "participant",
	});

	assert.equal(await bcrypt.compare("isolated-test-password", host.password), true);
	assert.equal(await User.findById(participant._id).then((user) => user.role), "participant");

	const oauth = await OAuthTransaction.create({
		stateHash: "migration-state-" + process.pid,
		provider: "github",
		browserBindingHash: "migration-browser-binding",
		expiresAt: new Date(Date.now() + 60000),
	});
	const consumed = await OAuthTransaction.findOneAndDelete({ _id: oauth._id });
	assert.equal(consumed.provider, "github");
	assert.equal(await OAuthTransaction.findById(oauth._id), null);

	const challenge = await Challenge.create({
		createdBy: host._id,
		title: "Migration Challenge",
		description: "Synthetic isolated database challenge",
		difficulty: "Beginner",
		files: [{ filename: "index.html", content: "<h1>Test</h1>" }],
	});
	const submission = await Submission.create({
		user: participant._id,
		username: participant.username,
		contest: challenge._id,
		htmlCode: "<h1>Submission</h1>",
		status: "Draft",
	});
	const updatedSubmission = await Submission.findOneAndUpdate(
		{ _id: submission._id },
		{ $set: { status: "Submitted", submittedAt: new Date(), score: 95, evaluated: true } },
		{ returnDocument: "after", runValidators: true },
	);
	assert.equal(updatedSubmission.status, "Submitted");
	assert.equal(updatedSubmission.score, 95);

	await Profile.create({
		userId: participant._id,
		username: participant.username,
		skills: ["JavaScript"],
	});
	await Contact.create({
		name: "Synthetic Contact",
		email: "contact@example.test",
		message: "Temporary migration integration record",
	});

	const leaderboard = await Submission.aggregate([
		{ $match: { contest: challenge._id, evaluated: true } },
		{ $group: { _id: "$contest", averageScore: { $avg: "$score" } } },
	]);
	assert.equal(leaderboard[0].averageScore, 95);

	const productChallenge = await ProductChallenge.create({
		createdBy: host._id,
		sourceMode: "manual",
		status: "draft",
		title: "Initial title",
	});
	await withProductArenaTransaction(async (session) => {
		const updated = await ProductChallenge.updateOwnedDraft({
			id: productChallenge._id,
			createdBy: host._id,
			expectedRevision: 0,
			content: {
				title: "Migration Arena Challenge",
				summary: "Synthetic arena challenge",
				category: "Migration",
				difficulty: "Beginner",
				expectedDurationHours: 2,
				problemStatement: "Create a synthetic migration solution.",
				objectives: ["Verify Mongoose 9"],
				requiredFeatures: ["Temporary database integration"],
				acceptanceCriteria: ["Transaction commit succeeds"],
				rubricWeights: { implementation: 100 },
			},
			session,
		});
		assert.equal(updated.title, "Migration Arena Challenge");

		const published = await ProductChallenge.publishDraftRevision({
			id: productChallenge._id,
			createdBy: host._id,
			expectedRevision: 1,
			publishedAt: new Date(),
			submissionDeadline: new Date(Date.now() + 86400000),
			session,
		});
		assert.equal(published.status, "published");
	});

	await withProductArenaTransaction(async (session) => {
		await ProductChallenge.coordinateEnrollment({
			id: productChallenge._id,
			session,
		});
		await ProductEnrollment.create([{
			challenge: productChallenge._id,
			participant: participant._id,
			status: "enrolled",
		}], { session });
	});

	const enrollment = await ProductEnrollment.findOne({
		challenge: productChallenge._id,
		participant: participant._id,
	});
	assert.equal(enrollment.status, "enrolled");

	const productSubmission = await ProductSubmission.create({
		challenge: productChallenge._id,
		participant: participant._id,
		repositoryUrl: "https://github.com/example/migration",
		deployedUrl: "https://migration.example.test",
		commitSha: "a".repeat(40),
		description: "Synthetic migration submission",
	});
	const evaluation = await ProductEvaluation.create({
		submission: productSubmission._id,
		challenge: productChallenge._id,
		participant: participant._id,
		submissionRevision: 0,
		commitSha: "a".repeat(40),
		requestedBy: host._id,
		status: "queued",
		lifecycleStage: "queued",
	});
	const job = await EvaluationJob.create({
		evaluation: evaluation._id,
		status: "queued",
	});

	const claimed = await EvaluationJob.claimEligible({
		leaseOwner: "migration-test-worker",
		leaseExpiresAt: new Date(Date.now() + 60000),
		now: new Date(),
	});
	assert.equal(claimed._id.toString(), job._id.toString());
	assert.equal(claimed.status, "running");

	const countBeforeRollback = await ProductEnrollment.countDocuments();
	await assert.rejects(
		withProductArenaTransaction(async (session) => {
			await ProductEnrollment.create([{
				challenge: productChallenge._id,
				participant: participant._id,
				status: "enrolled",
			}], { session });
		}),
	);
	assert.equal(await ProductEnrollment.countDocuments(), countBeforeRollback);

	await EvaluationJob.completeOwned({
		id: job._id,
		leaseOwner: "migration-test-worker",
		now: new Date(),
	});
	assert.equal((await EvaluationJob.findById(job._id)).status, "completed");
});
