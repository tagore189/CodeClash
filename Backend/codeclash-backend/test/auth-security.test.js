import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { generateGoogleAuthUrl, isGoogleOAuthConfigured } from "../config/googleOAuth.js";

process.env.JWT_SECRET = randomBytes(32).toString("base64url");
process.env.GOOGLE_CLIENT_ID = "";
process.env.GOOGLE_CLIENT_SECRET = "";
process.env.GOOGLE_REDIRECT_URI = "";

const { default: authRouter, findOrCreateGoogleUser } = await import("../routes/authRoutes.js");

function responseStub() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function invokeRoute(method, path, req, res) {
  const route = authRouter.stack.find((layer) =>
    layer.route?.path === path && layer.route.methods[method],
  )?.route;
  assert.ok(route, `Route ${method.toUpperCase()} ${path} is registered`);
  const layers = route.stack.filter((layer) => layer.method === method);
  let index = 0;
  const dispatch = async () => {
    if (index >= layers.length) return;
    await layers[index++].handle(req, res, (error) => {
      if (error) throw error;
      return dispatch();
    });
  };
  await dispatch();
}

function override(t, object, property, replacement) {
  const original = object[property];
  object[property] = replacement;
  t.after(() => {
    object[property] = original;
  });
}

test("public signup ignores a requested host role", async (t) => {
  let savedUser;
  override(t, User, "findOne", async () => null);
  override(t, User.prototype, "save", async function save() {
    savedUser = this;
    return this;
  });

  const res = responseStub();
  await invokeRoute("post", "/signup", {
    body: { email: "participant@example.test", password: "passphrase", userType: "host" },
  }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(savedUser.role, "participant");
  assert.equal(res.body.role, "participant");
  assert.equal(res.body.redirect, "/prompt");
});

test("login preserves the database role despite a conflicting client role", async (t) => {
  const password = await bcrypt.hash("correct-password", 4);
  override(t, User, "findOne", async () => ({
    _id: "existing-host",
    email: "host@example.test",
    password,
    role: "host",
  }));

  const res = responseStub();
  await invokeRoute("post", "/login", {
    body: {
      email: "host@example.test",
      password: "correct-password",
      userType: "participant",
    },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.role, "host");
  assert.equal(res.body.redirect, "/host");
});

test("new Google accounts are participants and existing roles are preserved", async () => {
  let savedUser;
  class NewUserModel {
    constructor(fields) {
      Object.assign(this, fields);
      this.profile = this.profile || {};
      this._id = "new-google-user";
    }

    async save() {
      savedUser = this;
    }

    static async findOne() {
      return null;
    }
  }

  await findOrCreateGoogleUser(NewUserModel, {
    email: "new-google@example.test",
    googleId: "google-id",
    name: "Participant",
    picture: "https://example.test/avatar.png",
    userType: "host",
  });
  assert.equal(savedUser.role, "participant");

  const existingHost = {
    email: "existing-host@example.test",
    role: "host",
    googleId: null,
    profile: {},
    async save() {},
  };
  class ExistingUserModel {
    static async findOne() {
      return existingHost;
    }
  }
  const linkedUser = await findOrCreateGoogleUser(ExistingUserModel, {
    email: existingHost.email,
    googleId: "existing-google-id",
    name: "Host",
    picture: "https://example.test/host.png",
  });

  assert.equal(linkedUser.role, "host");
  assert.equal(linkedUser.googleId, "existing-google-id");
});

test("Google OAuth is disabled when credentials are not configured", async () => {
  const res = responseStub();
  await invokeRoute("get", "/google", { query: { userType: "host" } }, res);
  assert.equal(res.statusCode, 503);
});

test("Google OAuth reads configuration at request time", (t) => {
  const previous = {
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
  };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  process.env.GOOGLE_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://example.test/auth/callback";

  assert.equal(isGoogleOAuthConfigured(), true);
  const authUrl = new URL(generateGoogleAuthUrl());
  assert.equal(authUrl.searchParams.get("client_id"), "test-client-id");
  assert.equal(authUrl.searchParams.get("state"), "participant");
});
