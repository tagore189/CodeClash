import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import mongoose from "mongoose";
import {
  authenticatedUserKey,
  BoundedMemoryStore,
  createRateLimiter,
  normalizedAccountKey,
} from "../src/middleware/rateLimit.js";
import { assignRequestId } from "../src/middleware/requestSecurity.js";

test("bounded store denies new keys at capacity and admits them after expiry", async (t) => {
  const store = new BoundedMemoryStore({ name: "test-capacity", maxKeys: 1 });
  store.init({ windowMs: 25 });
  t.after(() => store.shutdown());

  const first = await store.increment("first");
  const blocked = await store.increment("second");
  assert.equal(first.totalHits, 1);
  assert.equal(blocked.totalHits, Number.MAX_SAFE_INTEGER);

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal((await store.increment("second")).totalHits, 1);
});

test("bounded store stays within capacity under concurrent unique-key traffic", async (t) => {
  const store = new BoundedMemoryStore({ name: "test-concurrent-capacity", maxKeys: 10 });
  store.init({ windowMs: 60000 });
  t.after(() => store.shutdown());

  const results = await Promise.all(
    Array.from({ length: 100 }, (_, index) => store.increment(`key-${index}`)),
  );
  assert.equal(results.filter((result) => result.totalHits > 1).length, 90);
  assert.equal(store.current.size + store.previous.size, 10);
});

test("account limiter keys are normalized hashes rather than retained email addresses", () => {
  const first = normalizedAccountKey("  Student@Example.test ", "fallback");
  const second = normalizedAccountKey("student@example.test", "fallback");
  assert.equal(first, second);
  assert.match(first, /^account:[a-f0-9]{64}$/);
  assert.equal(first.includes("student"), false);
});

test("authenticated limit keys use MongoDB ObjectIds instead of shared IP fallbacks", () => {
  const userId = new mongoose.Types.ObjectId("64b000000000000000000001");
  assert.equal(
    authenticatedUserKey({ user: { _id: userId }, ip: "127.0.0.1" }),
    "user:64b000000000000000000001",
  );
});

test("HTTP rate limits return a bounded retry delay and request ID", async (t) => {
  const app = express();
  const limiter = createRateLimiter({
    name: "http-test",
    windowMs: 60000,
    limit: 1,
  });
  app.use(assignRequestId, limiter, (_req, res) => res.json({ success: true }));
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    limiter.shutdown();
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/`;

  assert.equal((await fetch(url)).status, 200);
  const limited = await fetch(url);
  const body = await limited.json();
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) >= 1);
  assert.match(limited.headers.get("x-request-id"), /^[0-9a-f-]{36}$/i);
  assert.equal(body.code, "RATE_LIMITED");
  assert.equal(body.requestId, limited.headers.get("x-request-id"));
});
