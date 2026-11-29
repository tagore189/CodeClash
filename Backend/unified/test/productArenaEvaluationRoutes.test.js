import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import ProductChallenge from "../src/modules/productArena/models/ProductChallenge.js";
import ProductSubmission from "../src/modules/productArena/models/ProductSubmission.js";
import ProductEvaluation from "../src/modules/productArena/models/ProductEvaluation.js";
import EvaluationJob from "../src/modules/productArena/models/EvaluationJob.js";
import User from "../src/models/User.js";
import { signToken } from "../src/security/jwt.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("base64url");
process.env.CORS_ORIGINS = "http://localhost:5173";
const [{ default: router }] = await Promise.all([import("../src/modules/productArena/routes/productArena.js")]);
const host = "64b000000000000000000001";
const otherHost = "64b000000000000000000002";
const participant = "64b000000000000000000003";
const otherParticipant = "64b000000000000000000004";
const challenge = "64b000000000000000000005";
const submission = "64b000000000000000000006";
const evaluation = "64b000000000000000000007";

function override(t, target, key, value) { const original = target[key]; target[key] = value; t.after(() => { target[key] = original; }); }
function token(t, id, role) { override(t, User, "findById", async (lookup) => ({ _id: lookup, role })); return signToken(id, role); }
function response() { return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } }; }
async function invoke(method, path, req, res) {
	const route = router.stack.find((layer) => layer.route?.path === path && layer.route.methods[method])?.route;
	assert.ok(route); const layers = route.stack.filter((layer) => layer.method === method); let index = 0;
	const next = async () => { if (index < layers.length) await layers[index++].handle(req, res, next); };
	await next();
}
function request({ auth, params = {}, body = {} } = {}) { return { headers: auth ? { authorization: `Bearer ${auth}` } : {}, params, body }; }
function submitted(overrides = {}) { return { _id: submission, challenge, participant, status: "submitted", revision: 2, commitSha: "a".repeat(40), ...overrides }; }

test("evaluation request route rejects unauthenticated users, participants, malformed ids, and bodies", async (t) => {
	let res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ params: { challengeId: challenge, submissionId: submission } }), res);
	assert.equal(res.statusCode, 401);
	res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ auth: token(t, participant, "participant"), params: { challengeId: challenge, submissionId: submission } }), res);
	assert.equal(res.statusCode, 403);
	res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ auth: token(t, host, "host"), params: { challengeId: "bad", submissionId: submission } }), res);
	assert.equal(res.statusCode, 400);
	res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ auth: token(t, host, "host"), params: { challengeId: challenge, submissionId: submission }, body: { challenge: otherHost, participant: otherParticipant, revision: 99, commitSha: "b".repeat(40), status: "completed", requestedBy: otherHost } }), res);
	assert.equal(res.statusCode, 400);
});

test("owning host creates an immutable snapshot and one job", async (t) => {
	override(t, ProductChallenge, "findOne", async (filter) => filter.createdBy === host ? { _id: challenge } : null);
	override(t, ProductSubmission, "findOne", async () => submitted());
	override(t, ProductEvaluation, "findOne", async () => null);
	let evaluationDocument; let jobDocument;
	override(t, ProductEvaluation, "create", async ([value]) => { evaluationDocument = value; return [{ ...value, _id: evaluation, createdAt: new Date() }]; });
	override(t, EvaluationJob, "create", async ([value]) => { jobDocument = value; return [value]; });
	override(t, mongoose, "startSession", async () => ({ withTransaction: async (work) => work(), endSession: async () => {} }));
	const res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ auth: token(t, host, "host"), params: { challengeId: challenge, submissionId: submission } }), res);
	assert.equal(res.statusCode, 201); assert.equal(res.body.success, true);
	assert.equal(evaluationDocument.submissionRevision, 2); assert.equal(evaluationDocument.commitSha, "a".repeat(40));
	assert.equal(evaluationDocument.requestedBy, host); assert.equal(jobDocument.evaluation, evaluation);
});

test("route denies another host, cross-challenge submission, and missing commit SHA", async (t) => {
	override(t, ProductChallenge, "findOne", async () => null);
	let res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ auth: token(t, otherHost, "host"), params: { challengeId: challenge, submissionId: submission } }), res);
	assert.equal(res.statusCode, 404);
	override(t, ProductChallenge, "findOne", async () => ({ _id: challenge }));
	override(t, ProductSubmission, "findOne", async () => null);
	res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ auth: token(t, host, "host"), params: { challengeId: challenge, submissionId: submission } }), res);
	assert.equal(res.statusCode, 404);
	override(t, ProductSubmission, "findOne", async () => submitted({ commitSha: "invalid" }));
	res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ auth: token(t, host, "host"), params: { challengeId: challenge, submissionId: submission } }), res);
	assert.equal(res.statusCode, 404);
});

test("evaluation status route scopes participants and hosts", async (t) => {
	const snapshot = { _id: evaluation, challenge, submission, participant, submissionRevision: 2, commitSha: "a".repeat(40), status: "queued", createdAt: new Date() };
	override(t, ProductEvaluation, "findById", async () => snapshot);
	let res = response();
	await invoke("get", "/evaluations/:evaluationId", request({ auth: token(t, participant, "participant"), params: { evaluationId: evaluation } }), res);
	assert.equal(res.statusCode, 200); assert.equal(res.body.data.status, "queued"); assert.equal(res.body.data.leaseOwner, undefined);
	res = response();
	await invoke("get", "/evaluations/:evaluationId", request({ auth: token(t, otherParticipant, "participant"), params: { evaluationId: evaluation } }), res);
	assert.equal(res.statusCode, 404);
	override(t, ProductChallenge, "findOne", async (filter) => String(filter.createdBy) === host ? { _id: challenge } : null);
	res = response();
	await invoke("get", "/evaluations/:evaluationId", request({ auth: token(t, host, "host"), params: { evaluationId: evaluation } }), res);
	assert.equal(res.statusCode, 200);
	res = response();
	await invoke("get", "/evaluations/:evaluationId", request({ auth: token(t, otherHost, "host"), params: { evaluationId: evaluation } }), res);
	assert.equal(res.statusCode, 404);
});

test("duplicate evaluation request returns existing snapshot without creating a job", async (t) => {
	const snapshot = { _id: evaluation, challenge, submission, participant, submissionRevision: 2, commitSha: "a".repeat(40), status: "queued" };
	override(t, ProductChallenge, "findOne", async () => ({ _id: challenge }));
	override(t, ProductSubmission, "findOne", async () => submitted());
	override(t, ProductEvaluation, "findOne", async () => snapshot);
	let createCalled = false; override(t, EvaluationJob, "create", async () => { createCalled = true; });
	const res = response();
	await invoke("post", "/challenges/:challengeId/submissions/:submissionId/evaluations", request({ auth: token(t, host, "host"), params: { challengeId: challenge, submissionId: submission } }), res);
	assert.equal(res.statusCode, 200); assert.equal(res.body.data._id, evaluation); assert.equal(createCalled, false);
});
