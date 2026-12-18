import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import { MongoRateLimitStore } from "../src/middleware/rateLimit.js";
import { assertIsolatedSessionMongoTarget } from "./sessionIntegrationTarget.js";

const mongoUri = process.env.CODECLASH_INTEGRATION_MONGO_URI;
const databaseName = `codeclash_rate_limit_${process.pid}_${randomBytes(6).toString("hex")}`;

test("MongoDB rate-limit stores share counters and enforce bounded capacity", async (t) => {
  assertIsolatedSessionMongoTarget(mongoUri);
  await mongoose.connect(mongoUri, { dbName: databaseName });

  const storeName = `integration-${process.pid}-${randomBytes(6).toString("hex")}`;
  const firstStore = new MongoRateLimitStore({
    name: storeName,
    maxKeys: 2,
    windowMs: 1000,
  });
  const secondStore = new MongoRateLimitStore({
    name: storeName,
    maxKeys: 2,
    windowMs: 1000,
  });
  t.after(async () => {
    firstStore.shutdown();
    secondStore.shutdown();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  assert.equal((await firstStore.increment("synthetic-client-one")).totalHits, 1);
  assert.equal((await secondStore.increment("synthetic-client-one")).totalHits, 2);
  assert.equal((await firstStore.increment("synthetic-client-two")).totalHits, 1);
  assert.equal(
    (await secondStore.increment("synthetic-client-three")).totalHits,
    Number.MAX_SAFE_INTEGER,
  );

  const storedEntries = await mongoose.connection.db
    .collection("rate_limit_entries")
    .find({ storeName, kind: "key" })
    .toArray();
  assert.equal(storedEntries.length, 2);
  assert.equal(
    storedEntries.some((entry) => JSON.stringify(entry).includes("synthetic-client")),
    false,
  );

  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.equal((await secondStore.increment("synthetic-client-three")).totalHits, 1);
  assert.equal((await firstStore.get("synthetic-client-three")).totalHits, 1);
  await firstStore.decrement("synthetic-client-three");
  assert.equal((await secondStore.get("synthetic-client-three")).totalHits, 0);
});
