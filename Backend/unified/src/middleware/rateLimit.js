import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { ipKeyGenerator, MemoryStore, rateLimit } from "express-rate-limit";

export const MAX_RATE_LIMIT_STORE_KEYS = 10000;

const stores = new Set();
const IPV6_SUBNET = 56;

export class BoundedMemoryStore extends MemoryStore {
  constructor({ name, maxKeys = MAX_RATE_LIMIT_STORE_KEYS } = {}) {
    super();
    this.name = name || "unnamed";
    this.maxKeys = maxKeys;
    this.lastCapacityWarningAt = 0;
    stores.add(this);
  }

  async increment(key) {
    const active = await this.get(key);
    if (active) return super.increment(key);

    this.removeExpiredKeys();
    if (this.current.size + this.previous.size >= this.maxKeys) {
      this.warnCapacity();
      return {
        totalHits: Number.MAX_SAFE_INTEGER,
        resetTime: this.earliestResetTime(),
      };
    }

    return super.increment(key);
  }

  shutdown() {
    super.shutdown();
    stores.delete(this);
  }

  removeExpiredKeys(now = Date.now()) {
    for (const map of [this.current, this.previous]) {
      for (const [key, client] of map) {
        if (client.resetTime.getTime() <= now) map.delete(key);
      }
    }
  }

  earliestResetTime() {
    let earliest = Number.POSITIVE_INFINITY;
    for (const map of [this.current, this.previous]) {
      for (const client of map.values()) {
        earliest = Math.min(earliest, client.resetTime.getTime());
      }
    }
    return new Date(Number.isFinite(earliest) ? earliest : Date.now() + this.windowMs);
  }

  warnCapacity() {
    const now = Date.now();
    if (now - this.lastCapacityWarningAt < 60000) return;
    this.lastCapacityWarningAt = now;
    console.error(JSON.stringify({
      event: "rate_limit_store_capacity",
      store: this.name,
      maxKeys: this.maxKeys,
    }));
  }
}

export class MongoRateLimitStore {
  constructor({ name, maxKeys = MAX_RATE_LIMIT_STORE_KEYS, windowMs = 60000 } = {}) {
    this.name = name || "unnamed";
    this.prefix = `${this.name}:`;
    this.maxKeys = maxKeys;
    this.windowMs = windowMs;
    this.capacityId = `rate-limit-capacity:${this.name}`;
    this.lastCapacityWarningAt = 0;
    this.indexPromise = null;
    stores.add(this);
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  async get(key) {
    const now = new Date();
    const collection = await this.collection();
    const entry = await collection.findOne({
      _id: this.keyId(key),
      expiresAt: { $gt: now },
    });
    return entry
      ? { totalHits: entry.hits, resetTime: entry.resetTime }
      : undefined;
  }

  async increment(key) {
    const now = new Date();
    const collection = await this.collection();
    const keyId = this.keyId(key);
    const activeEntry = await collection.findOneAndUpdate(
      { _id: keyId, expiresAt: { $gt: now } },
      { $inc: { hits: 1 } },
      { returnDocument: "after", includeResultMetadata: false },
    );
    if (activeEntry) {
      return { totalHits: activeEntry.hits, resetTime: activeEntry.resetTime };
    }

    return this.incrementNewKey(collection, keyId, now);
  }

  async decrement(key) {
    const collection = await this.collection();
    await collection.updateOne(
      { _id: this.keyId(key), expiresAt: { $gt: new Date() }, hits: { $gt: 0 } },
      { $inc: { hits: -1 } },
    );
  }

  async resetKey(key) {
    const collection = await this.collection();
    const client = mongoose.connection.getClient();
    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        const deleted = await collection.deleteOne(
          { _id: this.keyId(key), storeName: this.name, kind: "key" },
          { session },
        );
        if (deleted.deletedCount) {
          await collection.updateOne(
            { _id: this.capacityId, activeKeys: { $gt: 0 } },
            { $inc: { activeKeys: -1 } },
            { session },
          );
        }
      });
    } finally {
      await session.endSession();
    }
  }

  async resetAll() {
    const collection = await this.collection();
    const client = mongoose.connection.getClient();
    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        await collection.deleteMany(
          { storeName: this.name, kind: "key" },
          { session },
        );
        await collection.updateOne(
          { _id: this.capacityId },
          { $set: { storeName: this.name, kind: "capacity", activeKeys: 0 } },
          { upsert: true, session },
        );
      });
    } finally {
      await session.endSession();
    }
  }

  shutdown() {
    stores.delete(this);
  }

  async collection() {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      throw new Error("MongoDB rate-limit store is unavailable because the database is disconnected");
    }

    const collection = mongoose.connection.db.collection("rate_limit_entries");
    if (!this.indexPromise) {
      this.indexPromise = collection
        .createIndex({ storeName: 1, kind: 1, expiresAt: 1 })
        .catch((error) => {
          this.indexPromise = null;
          throw error;
        });
    }
    await this.indexPromise;
    return collection;
  }

  async incrementNewKey(collection, keyId, now) {
    const client = mongoose.connection.getClient();
    const session = client.startSession();
    let result;
    try {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          await session.withTransaction(async () => {
            await this.removeExpiredEntries(collection, now, session);
            let capacity = await collection.findOne(
              { _id: this.capacityId },
              { session },
            );
            if (!capacity) {
              const activeKeys = await collection.countDocuments(
                {
                  storeName: this.name,
                  kind: "key",
                  expiresAt: { $gt: now },
                },
                { session },
              );
              await collection.updateOne(
                { _id: this.capacityId },
                {
                  $setOnInsert: {
                    storeName: this.name,
                    kind: "capacity",
                    activeKeys,
                  },
                },
                { upsert: true, session },
              );
              capacity = await collection.findOne(
                { _id: this.capacityId },
                { session },
              );
            }

            const existing = await collection.findOne(
              { _id: keyId, expiresAt: { $gt: now } },
              { session },
            );
            if (existing) {
              const updated = await collection.findOneAndUpdate(
                { _id: keyId, expiresAt: { $gt: now } },
                { $inc: { hits: 1 } },
                { returnDocument: "after", includeResultMetadata: false, session },
              );
              if (!updated) throw new Error("Rate-limit counter changed during transaction");
              result = { totalHits: updated.hits, resetTime: updated.resetTime };
              return;
            }

            const reservation = await collection.updateOne(
              { _id: this.capacityId, activeKeys: { $lt: this.maxKeys } },
              { $inc: { activeKeys: 1 } },
              { session },
            );
            if (reservation.modifiedCount !== 1) {
              result = await this.capacityLimitResult(collection, now, session);
              return;
            }

            const resetTime = new Date(now.getTime() + this.windowMs);
            await collection.insertOne({
              _id: keyId,
              storeName: this.name,
              kind: "key",
              hits: 1,
              resetTime,
              expiresAt: resetTime,
            }, { session });
            result = { totalHits: 1, resetTime };
          });
          return result;
        } catch (error) {
          const retryable = error?.code === 11000 ||
            error?.code === 112 ||
            error?.hasErrorLabel?.("TransientTransactionError");
          if (!retryable || attempt === 3) throw error;
        }
      }
    } finally {
      await session.endSession();
    }
    throw new Error("Unable to update MongoDB rate-limit counter");
  }

  async removeExpiredEntries(collection, now, session) {
    const deleted = await collection.deleteMany(
      { storeName: this.name, kind: "key", expiresAt: { $lte: now } },
      { session },
    );
    if (deleted.deletedCount) {
      await collection.updateOne(
        { _id: this.capacityId },
        { $inc: { activeKeys: -deleted.deletedCount } },
        { session },
      );
    }
  }

  async capacityLimitResult(collection, now, session) {
    this.warnCapacity();
    const earliest = await collection.findOne(
      { storeName: this.name, kind: "key" },
      { sort: { expiresAt: 1 }, projection: { expiresAt: 1 }, session },
    );
    return {
      totalHits: Number.MAX_SAFE_INTEGER,
      resetTime: earliest?.expiresAt || new Date(now.getTime() + this.windowMs),
    };
  }

  keyId(key) {
    return createHash("sha256")
      .update(this.name)
      .update("\0")
      .update(key)
      .digest("hex");
  }

  warnCapacity() {
    const now = Date.now();
    if (now - this.lastCapacityWarningAt < 60000) return;
    this.lastCapacityWarningAt = now;
    console.error(JSON.stringify({
      event: "rate_limit_store_capacity",
      store: this.name,
      maxKeys: this.maxKeys,
    }));
  }
}

export function clientIpKey(req) {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  return `ip:${ipKeyGenerator(ip, IPV6_SUBNET)}`;
}

export function normalizedAccountKey(value, fallbackKey) {
  if (typeof value !== "string") return fallbackKey;
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized.length > 254) return fallbackKey;
  const digest = createHash("sha256").update(normalized).digest("hex");
  return `account:${digest}`;
}

export function requestAccountKey(req) {
  return normalizedAccountKey(req.body?.email, clientIpKey(req));
}

export function authenticatedUserKey(req) {
  const userId = req.user?._id ?? req.user?.id;
  if (typeof userId === "string" && userId) return `user:${userId}`;
  if (userId && typeof userId.toHexString === "function") {
    return `user:${userId.toHexString()}`;
  }
  return clientIpKey(req);
}

export function createRateLimiter({
  name,
  windowMs,
  limit,
  keyGenerator = clientIpKey,
  skipSuccessfulRequests = false,
  maxKeys = MAX_RATE_LIMIT_STORE_KEYS,
  storeType = process.env.RATE_LIMIT_STORE ||
    (process.env.NODE_ENV === "production" ? "mongodb" : "memory"),
}) {
  if (!["memory", "mongodb"].includes(storeType)) {
    throw new TypeError("Rate-limit store must be memory or mongodb");
  }
  const store = storeType === "mongodb"
    ? new MongoRateLimitStore({ name, maxKeys, windowMs })
    : new BoundedMemoryStore({ name, maxKeys });
  const limiter = rateLimit({
    windowMs,
    limit,
    keyGenerator,
    store,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests,
    passOnStoreError: false,
    handler(req, res) {
      const resetTime = req.rateLimit?.resetTime;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(((resetTime?.getTime() ?? Date.now() + windowMs) - Date.now()) / 1000),
      );
      console.warn(JSON.stringify({ event: "rate_limit_reached", limiter: name, requestId: res.locals?.requestId }));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      res.setHeader("Cache-Control", "no-store");
      return res.status(429).json({
        success: false,
        code: "RATE_LIMITED",
        message: "Too many requests. Try again later.",
        retryAfterSeconds,
        requestId: res.locals?.requestId,
      });
    },
  });
  limiter.shutdown = () => store.shutdown();
  return limiter;
}

export function shutdownRateLimitStores() {
  for (const store of [...stores]) store.shutdown();
}
