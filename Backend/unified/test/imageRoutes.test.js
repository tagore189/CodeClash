import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createConfig } from "../src/config.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("base64url");
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.IMAGE_STORAGE_PROVIDER = "cloudinary";
process.env.CLOUDINARY_CLOUD_NAME = "mock-cloud";
process.env.CLOUDINARY_API_KEY = "mock-key";
process.env.CLOUDINARY_API_SECRET = "mock-secret";

const [{ default: Profile }, { default: Challenge }, { default: profileRouter }, { default: challengesRouter }] = await Promise.all([
  import("../src/models/Profile.js"),
  import("../src/models/Challenge.js"),
  import("../src/routes/profile.js"),
  import("../src/routes/challenges.js"),
]);

const userId = "64b000000000000000000001";
const otherUserId = "64b000000000000000000002";
const challengeId = "64b000000000000000000003";
const oldId = `codeclash/profiles/${randomUUID()}`;
const newId = `codeclash/profiles/${randomUUID()}`;

function override(t, object, property, replacement) {
  const original = object[property];
  object[property] = replacement;
  t.after(() => { object[property] = original; });
}

function response() {
  return {
    statusCode: 200, headers: {}, locals: { requestId: "route-test" },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    set(name, value) { this.headers[name] = value; return this; },
  };
}

function route(router, method, pathname) {
  const found = router.stack.find((layer) => layer.route?.path === pathname && layer.route.methods[method]);
  assert.ok(found, `${method.toUpperCase()} ${pathname} is registered`);
  return found.route.stack;
}

async function invokeHandler(layers, req, res) {
  return layers.at(-1).handle(req, res);
}

async function validateAndUpload(layers, req, res) {
  const validator = layers.at(-2).handle;
  let nextError;
  await validator(req, res, (error) => { nextError = error; });
  return nextError;
}

async function tempImage(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "codeclash-route-image-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const filePath = path.join(root, "valid.png");
  const bytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  bytes.writeUInt32BE(1, 16);
  bytes.writeUInt32BE(1, 20);
  await writeFile(filePath, bytes);
  return { path: filePath, mimetype: "image/png", size: bytes.length };
}

function mockCloudinary(t, { failUpload = false, failDelete = false } = {}) {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const body = init?.body;
    const isDelete = String(url).endsWith("/image/destroy");
    calls.push({ url: String(url), isDelete, publicId: body?.get("public_id") });
    if ((isDelete && failDelete) || (!isDelete && failUpload)) return Response.json({ error: { message: "mock failure" } }, { status: 500 });
    if (isDelete) return Response.json({ result: "ok" });
    const publicId = body.get("public_id");
    return Response.json({ public_id: publicId, secure_url: `https://res.cloudinary.com/mock-cloud/image/upload/v1/${publicId}.png` });
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  return calls;
}

function uploadRequest(file, { body = {}, owner = userId, params = {} } = {}) {
  return { file, body, params, user: { _id: owner, role: "host", email: "host@example.test" }, method: "POST" };
}

test("profile avatar upload and replacement persist Cloudinary assets and retire only the previous asset", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(profileRouter, "post", "/upload-profile-pic");
  const profile = { _id: "64b000000000000000000010", userId, avatarAssetId: oldId };
  override(t, Profile, "findOne", async (filter) => { assert.equal(String(filter.userId), userId); return profile; });
  override(t, Profile, "findOneAndUpdate", async (filter, update) => {
    assert.equal(String(filter.userId), userId);
    assert.equal(filter.avatarAssetId, oldId);
    Object.assign(profile, update.$set);
    return profile;
  });
  const req = uploadRequest(await tempImage(t));
  const res = response();
  assert.equal(await validateAndUpload(layers, req, res), undefined);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(profile.avatarAssetId, calls.find((call) => !call.isDelete).publicId);
  assert.equal(calls.filter((call) => call.isDelete)[0].publicId, oldId);
});

test("profile avatar deletion clears only the authenticated user's asset", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(profileRouter, "delete", "/avatar");
  const profile = { _id: "64b000000000000000000010", userId, avatarAssetId: oldId };
  override(t, Profile, "findOne", async (filter) => { assert.equal(String(filter.userId), userId); return profile; });
  override(t, Profile, "findOneAndUpdate", async (filter, update) => {
    assert.equal(String(filter.userId), userId);
    assert.equal(filter.avatarAssetId, oldId);
    Object.assign(profile, update.$set);
    return profile;
  });
  const res = response();
  await invokeHandler(layers, { user: { _id: userId } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(profile.avatarAssetId, null);
  assert.equal(calls[0].publicId, oldId);
});

test("challenge image upload and replacement retain ownership and use compare-and-set asset IDs", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(challengesRouter, "put", "/:id");
  const previousAssetId = `codeclash/challenges/${randomUUID()}`;
  const challenge = { _id: challengeId, createdBy: userId, imageAssetId: previousAssetId };
  override(t, Challenge, "findOne", async (filter) => {
    assert.equal(String(filter._id), challengeId);
    assert.equal(String(filter.createdBy), userId);
    return { ...challenge };
  });
  override(t, Challenge, "findOneAndUpdate", async (filter, update) => {
    assert.equal(String(filter.createdBy), userId);
    assert.equal(filter.imageAssetId, challenge.imageAssetId);
    Object.assign(challenge, update.$set);
    return { ...challenge };
  });
  const req = uploadRequest(await tempImage(t), { body: { title: "Updated" }, params: { id: challengeId } });
  const res = response();
  assert.equal(await validateAndUpload(layers, req, res), undefined);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(challenge.imageAssetId, calls.find((call) => !call.isDelete).publicId);
  assert.equal(calls.filter((call) => call.isDelete)[0].publicId, previousAssetId);
});

test("first profile avatar upload creates the authenticated user's profile with the provider reference", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(profileRouter, "post", "/upload-profile-pic");
  let savedProfile;
  override(t, Profile, "findOne", async (filter) => { assert.equal(String(filter.userId), userId); return null; });
  override(t, Profile.prototype, "save", async function save() { savedProfile = this; this._id = "64b000000000000000000011"; });
  const req = uploadRequest(await tempImage(t));
  const res = response();
  assert.equal(await validateAndUpload(layers, req, res), undefined);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(String(savedProfile.userId), userId);
  assert.equal(savedProfile.avatarAssetId, calls[0].publicId);
  assert.equal(calls.length, 1);
});

test("challenge creation persists uploaded image provider reference", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(challengesRouter, "post", "/");
  let created;
  override(t, Challenge, "create", async (value) => { created = value; return { ...value, _id: challengeId }; });
  const req = uploadRequest(await tempImage(t), { body: { title: "New challenge" } });
  const res = response();
  assert.equal(await validateAndUpload(layers, req, res), undefined);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 201);
  assert.equal(created.imageAssetId, calls[0].publicId);
  assert.equal(created.createdBy, userId);
});

test("challenge image deletion is owner-scoped and deletes the stored Cloudinary asset", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(challengesRouter, "delete", "/:id/image");
  const challengeAssetId = `codeclash/challenges/${randomUUID()}`;
  const challenge = { _id: challengeId, createdBy: userId, imageAssetId: challengeAssetId };
  override(t, Challenge, "findOne", async (filter) => {
    assert.equal(String(filter._id), challengeId);
    assert.equal(String(filter.createdBy), userId);
    return challenge;
  });
  override(t, Challenge, "findOneAndUpdate", async (filter, update) => {
    assert.equal(filter.imageAssetId, challengeAssetId);
    Object.assign(challenge, update.$set);
    return challenge;
  });
  const res = response();
  await invokeHandler(layers, { user: { _id: userId }, params: { id: challengeId } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(challenge.imageAssetId, null);
  assert.equal(calls[0].publicId, challengeAssetId);
});

test("unauthenticated image upload and deletion are rejected by route authentication middleware", async () => {
  const cases = [
    [route(profileRouter, "post", "/upload-profile-pic"), "POST"],
    [route(profileRouter, "delete", "/avatar"), "DELETE"],
    [route(challengesRouter, "put", "/:id"), "PUT"],
    [route(challengesRouter, "delete", "/:id/image"), "DELETE"],
  ];
  for (const [layers, method] of cases) {
    const res = response();
    await layers[0].handle({ headers: {}, method }, res, () => assert.fail("unauthenticated request proceeded"));
    assert.equal(res.statusCode, 401);
  }
});

test("challenge image replacement rejects cross-owner resources and cleans the newly uploaded asset", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(challengesRouter, "put", "/:id");
  override(t, Challenge, "findOne", async (filter) => {
    assert.equal(String(filter.createdBy), otherUserId);
    return null;
  });
  const req = uploadRequest(await tempImage(t), { owner: otherUserId, body: { title: "Attempt" }, params: { id: challengeId } });
  const res = response();
  await validateAndUpload(layers, req, res);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 404);
  assert.equal(calls.filter((call) => call.isDelete).length, 1);
});

test("profile replacement persistence failure removes new asset and retains old database reference", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(profileRouter, "post", "/upload-profile-pic");
  const profile = { _id: "64b000000000000000000010", userId, avatarAssetId: oldId };
  override(t, Profile, "findOne", async () => profile);
  override(t, Profile, "findOneAndUpdate", async () => { throw new Error("synthetic database failure"); });
  const req = uploadRequest(await tempImage(t));
  const res = response();
  await validateAndUpload(layers, req, res);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 500);
  assert.equal(profile.avatarAssetId, oldId);
  assert.equal(calls.filter((call) => call.isDelete).length, 1);
  assert.equal(calls.find((call) => call.isDelete).publicId, calls.find((call) => !call.isDelete).publicId);
});

test("challenge persistence failure cleans the new asset without deleting the previous asset", async (t) => {
  const calls = mockCloudinary(t);
  const priorAssetId = `codeclash/challenges/${randomUUID()}`;
  const layers = route(challengesRouter, "put", "/:id");
  override(t, Challenge, "findOne", async () => ({ _id: challengeId, createdBy: userId, imageAssetId: priorAssetId }));
  override(t, Challenge, "findOneAndUpdate", async () => { throw new Error("synthetic database failure"); });
  const req = uploadRequest(await tempImage(t), { body: { title: "Change" }, params: { id: challengeId } });
  const res = response();
  await validateAndUpload(layers, req, res);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.filter((call) => call.isDelete).length, 1);
  assert.notEqual(calls.find((call) => call.isDelete).publicId, priorAssetId);
});

test("racing profile replacement returns conflict and cleans the losing upload", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(profileRouter, "post", "/upload-profile-pic");
  override(t, Profile, "findOne", async () => ({ _id: "64b000000000000000000010", userId, avatarAssetId: oldId }));
  override(t, Profile, "findOneAndUpdate", async () => null);
  const req = uploadRequest(await tempImage(t));
  const res = response();
  await validateAndUpload(layers, req, res);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 409);
  assert.equal(calls.filter((call) => call.isDelete).length, 1);
});

test("racing challenge replacement preserves the winning asset and cleans the losing upload", async (t) => {
  const calls = mockCloudinary(t);
  const priorAssetId = `codeclash/challenges/${randomUUID()}`;
  const layers = route(challengesRouter, "put", "/:id");
  override(t, Challenge, "findOne", async () => ({ _id: challengeId, createdBy: userId, imageAssetId: priorAssetId }));
  override(t, Challenge, "findOneAndUpdate", async () => null);
  const req = uploadRequest(await tempImage(t), { body: { title: "Racing update" }, params: { id: challengeId } });
  const res = response();
  await validateAndUpload(layers, req, res);
  await invokeHandler(layers, req, res);
  assert.equal(res.statusCode, 409);
  assert.equal(calls.filter((call) => call.isDelete).length, 1);
  assert.notEqual(calls.find((call) => call.isDelete).publicId, priorAssetId);
});

test("invalid image content never reaches Cloudinary", async (t) => {
  const calls = mockCloudinary(t);
  const layers = route(profileRouter, "post", "/upload-profile-pic");
  const root = await mkdtemp(path.join(os.tmpdir(), "codeclash-route-invalid-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const filePath = path.join(root, "spoof.png");
  const bytes = Buffer.from("<svg onload=alert(1)>");
  await writeFile(filePath, bytes);
  const req = uploadRequest({ path: filePath, mimetype: "image/png", size: bytes.length });
  const res = response();
  assert.equal(await validateAndUpload(layers, req, res), undefined);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.length, 0);
});

test("provider upload failure does not run persistence handler", async (t) => {
  const calls = mockCloudinary(t, { failUpload: true });
  const layers = route(profileRouter, "post", "/upload-profile-pic");
  const req = uploadRequest(await tempImage(t));
  const res = response();
  const error = await validateAndUpload(layers, req, res);
  assert.match(error.message, /Cloudinary image storage request failed/);
  assert.equal(calls.length, 1);
});

test("provider deletion failure does not restore an already removed avatar reference", async (t) => {
  const calls = mockCloudinary(t, { failDelete: true });
  const layers = route(profileRouter, "delete", "/avatar");
  const profile = { _id: "64b000000000000000000010", userId, avatarAssetId: oldId };
  override(t, Profile, "findOne", async () => profile);
  override(t, Profile, "findOneAndUpdate", async (_filter, update) => { Object.assign(profile, update.$set); return profile; });
  const res = response();
  await invokeHandler(layers, { user: { _id: userId } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(profile.avatarAssetId, null);
  assert.equal(calls.length, 1);
});

test("production requires Cloudinary credentials and challenge images have no private-access model", () => {
  const env = {
    NODE_ENV: "production",
    MONGO_URI: "mongodb+srv://cluster.mongodb.net/codeclash",
    JWT_SECRET: randomBytes(32).toString("base64url"),
    CORS_ORIGINS: "https://app.example.test",
    EXECUTABLE_PREVIEW_ORIGIN: "https://preview.example.test",
    IMAGE_STORAGE_PROVIDER: "cloudinary",
  };
  assert.throws(() => createConfig(env), /CLOUDINARY_CLOUD_NAME\/CLOUDINARY_API_KEY\/CLOUDINARY_API_SECRET/);
  assert.equal(Challenge.schema.path("private"), undefined);
  assert.equal(Challenge.schema.path("privateImage"), undefined);
});
