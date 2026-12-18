import { logSafeError } from "../middleware/safeErrors.js";

export class SocketSessionRegistry {
  constructor({ revalidationIntervalMs = 30000, revalidationTimeoutMs = 5000 } = {}) {
    this.revalidationIntervalMs = revalidationIntervalMs;
    this.revalidationTimeoutMs = revalidationTimeoutMs;
    this.entries = new Map();
  }

  register(socket, {
    sessionIdHash,
    expiresAt,
    revalidate,
    revalidationIntervalMs,
    revalidationTimeoutMs,
  }) {
    if (!socket || typeof socket.disconnect !== "function") {
      throw new TypeError("A Socket.IO socket is required");
    }
    if (typeof sessionIdHash !== "string" || !sessionIdHash) {
      throw new TypeError("A session identifier hash is required");
    }

    let entry = this.entries.get(sessionIdHash);
    if (!entry) {
      entry = { sockets: new Map(), expiresAt: null, timer: null, revalidationTimer: null };
      this.entries.set(sessionIdHash, entry);
    }
    entry.sockets.set(socket, typeof revalidate === "function" ? revalidate : null);

    if (expiresAt instanceof Date && (!entry.expiresAt || expiresAt < entry.expiresAt)) {
      entry.expiresAt = expiresAt;
    }
    this._scheduleExpiry(sessionIdHash, entry);
    const intervalMs = Number.isInteger(revalidationIntervalMs)
      && revalidationIntervalMs > 0
      ? revalidationIntervalMs
      : this.revalidationIntervalMs;
    entry.revalidationIntervalMs = intervalMs;
    entry.revalidationTimeoutMs = Number.isInteger(revalidationTimeoutMs)
      && revalidationTimeoutMs > 0
      ? revalidationTimeoutMs
      : this.revalidationTimeoutMs;
    this._scheduleRevalidation(sessionIdHash, entry);
  }

  unregister(socket) {
    for (const [sessionIdHash, entry] of this.entries) {
      entry.sockets.delete(socket);
      if (entry.sockets.size === 0) this._deleteEntry(sessionIdHash, entry);
    }
  }

  disconnectSession(sessionIdHash, reason = "Session revoked") {
    if (typeof sessionIdHash !== "string") return 0;
    const entry = this.entries.get(sessionIdHash);
    if (!entry) return 0;
    let count = 0;
    for (const socket of [...entry.sockets.keys()]) {
      socket.emit("session-invalid", { message: reason });
      socket.disconnect(true);
      count += 1;
    }
    this._deleteEntry(sessionIdHash, entry);
    return count;
  }

  _scheduleExpiry(sessionIdHash, entry) {
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = null;
    if (!(entry.expiresAt instanceof Date)) return;

    const delay = Math.max(0, Math.min(entry.expiresAt.getTime() - Date.now(), 2147483647));
    entry.timer = setTimeout(() => {
      this.disconnectSession(sessionIdHash, "Session expired");
    }, delay);
  }

  _scheduleRevalidation(sessionIdHash, entry) {
    if (entry.revalidationTimer) clearTimeout(entry.revalidationTimer);
    entry.revalidationTimer = setTimeout(async () => {
      const currentEntry = this.entries.get(sessionIdHash);
      if (!currentEntry) return;

      for (const [socket, revalidate] of [...currentEntry.sockets]) {
        if (!revalidate) continue;
        let timeout;
        try {
          const valid = await Promise.race([
            Promise.resolve().then(() => revalidate(socket)),
            new Promise((_, reject) => {
              timeout = setTimeout(
                () => reject(new Error("Socket authorization revalidation timed out")),
                currentEntry.revalidationTimeoutMs || this.revalidationTimeoutMs,
              );
            }),
          ]);
          if (valid === false) {
            socket.emit("session-invalid", { message: "Session authorization changed" });
            socket.disconnect(true);
          }
        } catch (error) {
          logSafeError(null, error, "socket_authorization_revalidation_failed");
          socket.emit("session-invalid", { message: "Unable to verify session authorization" });
          socket.disconnect(true);
        } finally {
          clearTimeout(timeout);
        }
      }

      if (this.entries.has(sessionIdHash)) {
        this._scheduleRevalidation(sessionIdHash, this.entries.get(sessionIdHash));
      }
    }, entry.revalidationIntervalMs || this.revalidationIntervalMs);
  }

  clear() {
    for (const [sessionIdHash, entry] of this.entries) {
      this._deleteEntry(sessionIdHash, entry);
    }
  }

  _deleteEntry(sessionIdHash, entry) {
    if (entry.timer) clearTimeout(entry.timer);
    if (entry.revalidationTimer) clearTimeout(entry.revalidationTimer);
    entry.timer = null;
    entry.revalidationTimer = null;
    entry.sockets.clear();
    this.entries.delete(sessionIdHash);
  }

  size() {
    return this.entries.size;
  }
}

export const socketSessionRegistry = new SocketSessionRegistry();
