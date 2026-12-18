import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";
import { login } from "../src/controllers/authController.js";

test("login accepts legacy accounts without verification or token version fields", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFindOne = User.findOne;
  const originalUpdateOne = User.updateOne;
  const password = "legacy-account-password";
  const legacyUser = {
    _id: "legacy-user-id",
    name: "Legacy User",
    email: "legacy@example.com",
    role: "customer",
    isActive: true,
    emailVerified: undefined,
    tokenVersion: undefined,
    password: await bcrypt.hash(password, 4),
  };
  let versionUpdate;
  let responseStatus;
  let responseBody;

  process.env.JWT_SECRET = "test-secret-for-legacy-login";
  User.findOne = () => ({
    select: async () => legacyUser,
  });
  User.updateOne = async (...args) => {
    versionUpdate = args;
    return { modifiedCount: 1 };
  };

  const response = {
    status(status) {
      responseStatus = status;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
    cookie() {
      return this;
    },
  };

  try {
    await login(
      { body: { email: legacyUser.email, password }, headers: {} },
      response
    );

    assert.equal(responseStatus, 200);
    assert.equal(responseBody.user.emailVerified, true);
    assert.equal(legacyUser.tokenVersion, 1);
    assert.deepEqual(versionUpdate, [
      { _id: legacyUser._id },
      { $set: { tokenVersion: 1 } },
    ]);
  } finally {
    User.findOne = originalFindOne;
    User.updateOne = originalUpdateOne;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("login reports missing JWT configuration instead of signing with an unsafe fallback", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFindOne = User.findOne;
  const user = {
    _id: "configured-user-id",
    email: "user@example.com",
    role: "customer",
    isActive: true,
    emailVerified: true,
    tokenVersion: 1,
    password: await bcrypt.hash("valid-password", 4),
  };
  let responseStatus;
  let responseBody;

  delete process.env.JWT_SECRET;
  User.findOne = () => ({
    select: async () => user,
  });

  const response = {
    status(status) {
      responseStatus = status;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  try {
    await login(
      { body: { email: user.email, password: "valid-password" }, headers: {} },
      response
    );

    assert.equal(responseStatus, 503);
    assert.match(responseBody.message, /JWT_SECRET is not configured/);
  } finally {
    User.findOne = originalFindOne;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
