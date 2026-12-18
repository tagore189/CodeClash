import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createConfig } from "../src/config.js";
import {
  assignRequestId,
  rejectUnsafeRequestInput,
} from "../src/middleware/requestSecurity.js";

test("request IDs are generated server-side and unsafe nested keys are rejected", () => {
  const res = {
    locals: {},
    setHeader(name, value) {
      this.header = { name, value };
    },
  };
  let nextCalled = false;
  assignRequestId({}, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(res.header.name, "X-Request-ID");
  assert.equal(res.locals.requestId, res.header.value);

  const badResponse = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  rejectUnsafeRequestInput(
    { body: { profile: { $where: "true" } }, query: {} },
    badResponse,
    () => assert.fail("unsafe input must be rejected"),
  );
  assert.equal(badResponse.statusCode, 400);
  assert.equal(badResponse.body.code, "INVALID_INPUT");
});

test("request inspection ignores source-code values and rejects excessive nesting", () => {
  let nextCalled = false;
  rejectUnsafeRequestInput(
    { body: { jsCode: "const query = { $gt: 'source text' };" }, query: {} },
    { locals: {} },
    () => { nextCalled = true; },
  );
  assert.equal(nextCalled, true);

  let deeplyNested = {};
  let cursor = deeplyNested;
  for (let depth = 0; depth < 34; depth += 1) {
    cursor.child = {};
    cursor = cursor.child;
  }
  const response = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  rejectUnsafeRequestInput(
    { body: deeplyNested, query: {} },
    response,
    () => assert.fail("excessive nesting must be rejected"),
  );
  assert.equal(response.statusCode, 400);
});

test("trusted proxy configuration accepts only bounded literal networks", () => {
  const secret = randomBytes(32).toString("base64url");
  const config = createConfig({
    NODE_ENV: "test",
    JWT_SECRET: secret,
    TRUSTED_PROXY_CIDRS: "127.0.0.1/32,2001:db8::1/128",
    API_RATE_LIMIT_MAX_REQUESTS: "1200",
  });
  assert.deepEqual(config.trustedProxyCidrs, ["127.0.0.1/32", "2001:db8::1/128"]);
  assert.equal(config.apiRateLimitMaxRequests, 1200);

  for (const trustedProxyCidrs of [
    "0.0.0.0/0",
    "::/0",
    "trusted-proxy",
    "127.0.0.1/33",
    "127.0.0.1/32/4",
  ]) {
    assert.throws(
      () => createConfig({
        NODE_ENV: "test",
        TRUSTED_PROXY_CIDRS: trustedProxyCidrs,
      }),
      /TRUSTED_PROXY_CIDRS/,
    );
  }
});
