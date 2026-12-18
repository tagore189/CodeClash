import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createCloudinaryImageStorage } from "../src/services/imageStorage.js";

test("Cloudinary adapter uploads only to its fixed image endpoint and validates delivery host", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "codeclash-image-mock-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const filePath = path.join(root, "sample.png");
  await writeFile(filePath, Buffer.from("synthetic-image"));
  let observed;
  const storage = createCloudinaryImageStorage({ cloudName: "mock-cloud", apiKey: "mock-key", apiSecret: "mock-secret" }, {
    now: () => 1700000000,
    uuid: () => "12345678-1234-1234-1234-123456789abc",
    fetchImpl: async (url, init) => {
      observed = { url: String(url), init };
      return Response.json({ secure_url: "https://res.cloudinary.com/mock-cloud/image/upload/v1/codeclash/profiles/12345678-1234-1234-1234-123456789abc.png", public_id: "codeclash/profiles/12345678-1234-1234-1234-123456789abc" });
    },
  });
  const asset = await storage.uploadFile({ path: filePath, mimetype: "image/png" }, "codeclash/profiles");
  assert.equal(asset.provider, "cloudinary");
  assert.match(asset.url, /^https:\/\/res\.cloudinary\.com\//);
  assert.equal(observed.url, "https://api.cloudinary.com/v1_1/mock-cloud/image/upload");
  assert.equal(observed.init.body.get("api_key"), "mock-key");
  assert.equal(observed.init.body.get("transformation"), "c_limit,w_1600,h_1600,q_auto,fl_strip_profile");
  assert.equal(observed.init.body.has("mock-secret"), false);
  assert.equal(observed.init.body.has("signature"), true);
});

test("Cloudinary adapter never accepts arbitrary deletion identifiers", async () => {
  let requests = 0;
  const storage = createCloudinaryImageStorage({ cloudName: "mock-cloud", apiKey: "mock-key", apiSecret: "mock-secret" }, {
    fetchImpl: async () => { requests += 1; return Response.json({ result: "ok" }); },
  });
  assert.equal(await storage.deleteAsset("someone-elses/asset"), false);
  assert.equal(requests, 0);
});

test("Cloudinary deletion is signed server-side for a namespace-scoped asset", async () => {
  let observed;
  const storage = createCloudinaryImageStorage({ cloudName: "mock-cloud", apiKey: "mock-key", apiSecret: "mock-secret" }, {
    now: () => 1700000000,
    fetchImpl: async (url, init) => {
      observed = { url: String(url), init };
      return Response.json({ result: "ok" });
    },
  });
  const deleted = await storage.deleteAsset("codeclash/challenges/12345678-1234-1234-1234-123456789abc");
  assert.equal(deleted, true);
  assert.equal(observed.url, "https://api.cloudinary.com/v1_1/mock-cloud/image/destroy");
  assert.equal(observed.init.body.get("timestamp"), "1700000000");
  assert.equal(observed.init.body.get("api_key"), "mock-key");
  assert.equal(observed.init.body.has("signature"), true);
  assert.equal(observed.init.body.has("api_secret"), false);
});
