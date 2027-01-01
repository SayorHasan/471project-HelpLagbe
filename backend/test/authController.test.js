import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";
import { getCsrfToken, login, verifyEmail } from "../src/controllers/authController.js";
import { ACCESS_COOKIE_NAME } from "../src/utils/authCookies.js";
import {
  createAccountToken,
  hashAccountToken,
} from "../src/utils/accountTokens.js";

test("session bootstrap distinguishes guests without exposing access credentials", () => {
  for (const cookie of [undefined, "other=1", `${ACCESS_COOKIE_NAME}=sample-credential`]) {
    const result = getCsrfToken({ headers: { cookie } }, {
      cookie() {},
      set(name, value) {
        assert.equal(name, "Cache-Control");
        assert.match(value, /no-store/);
      },
      status(code) { assert.equal(code, 200); return this; },
      json(body) { return body; },
    });
    assert.ok(result.csrfToken);
    assert.equal(result.hasSessionCookie, Boolean(cookie?.includes("sample-credential")));
    assert.doesNotMatch(JSON.stringify(result), /sample-credential/);
  }
});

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
    assert.equal(legacyUser.tokenVersion, 0);
    assert.deepEqual(versionUpdate, [
      { _id: legacyUser._id },
      { $set: { tokenVersion: 0 } },
    ]);
  } finally {
    User.findOne = originalFindOne;
    User.updateOne = originalUpdateOne;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("login explicitly reports suspension for customers and providers", async (t) => {
  const password = "suspended-account-password";
  const hash = await bcrypt.hash(password, 4);
  let role = "customer";
  t.mock.method(User, "findOne", () => ({ select: async () => ({ role, isActive: false, password: hash }) }));
  for (const currentRole of ["customer", "provider"]) {
    role = currentRole;
    const response = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await login({ body: { email: "user@example.com", password }, headers: {} }, response);
    assert.equal(response.code, 403);
    assert.match(response.body.message, /account has been suspended/i);
    assert.equal(
      response.body.code,
      currentRole === "provider" ? "PROVIDER_SUSPENDED" : "CUSTOMER_SUSPENDED"
    );
  }
});

test("email verification marks the account verified and consumes the token", async () => {
  const originalFindOne = User.findOne;
  const token = createAccountToken();
  const user = {
    emailVerified: false,
    emailVerificationTokenHash: hashAccountToken(token),
    emailVerificationExpiresAt: new Date(Date.now() + 60_000),
    save: async () => {},
  };
  let responseStatus;
  let responseBody;

  User.findOne = async () => user;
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
    await verifyEmail({ body: { token } }, response);

    assert.equal(responseStatus, 200);
    assert.equal(user.emailVerified, true);
    assert.equal(user.emailVerificationTokenHash, undefined);
    assert.equal(user.emailVerificationExpiresAt, undefined);
    assert.match(responseBody.message, /verified/i);
  } finally {
    User.findOne = originalFindOne;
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
