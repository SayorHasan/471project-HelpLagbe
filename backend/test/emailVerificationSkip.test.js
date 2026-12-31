import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";
import SuspendedIdentity from "../src/models/SuspendedIdentity.js";
import { login, register } from "../src/controllers/authController.js";
import { skipEmailVerification as isEmailVerificationSkipped } from "../src/utils/emailVerification.js";

const createResponse = () => ({
  statusCode: 200,
  body: undefined,
  cookies: [],
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
  cookie(name) {
    this.cookies.push(name);
    return this;
  },
});

// Runs `run` with temporary env values and stubbed User methods, then restores both.
const withDemoSetup = async ({ skip, stubs }, run) => {
  const envKeys = ["SKIP_EMAIL_VERIFICATION", "JWT_SECRET", "MAILTRAP_API_TOKEN", "CLIENT_URL"];
  const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const previousMethods = Object.fromEntries(
    Object.keys(stubs).map((name) => [name, User[name]])
  );
  const previousIdentityFind = SuspendedIdentity.find;
  SuspendedIdentity.find = () => ({ select: () => ({ lean: async () => [] }) });

  process.env.JWT_SECRET = "test-secret-for-email-verification-skip";
  // No Mailtrap token: any email attempt fails, which must never break the flow.
  delete process.env.MAILTRAP_API_TOKEN;
  delete process.env.CLIENT_URL;
  if (skip === undefined) delete process.env.SKIP_EMAIL_VERIFICATION;
  else process.env.SKIP_EMAIL_VERIFICATION = skip;
  Object.assign(User, stubs);

  try {
    await run();
  } finally {
    for (const key of envKeys) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
    Object.assign(User, previousMethods);
    SuspendedIdentity.find = previousIdentityFind;
  }
};

const registerRequest = () => ({
  headers: {},
  body: {
    name: "Demo Customer",
    email: "Demo.Customer@Example.com",
    password: "demo-password-123",
    role: "customer",
    phone: "01700000000",
  },
});

const stubsForRegister = (created) => ({
  findOne: async () => null,
  updateOne: async () => ({ modifiedCount: 1 }),
  create: async (data) => {
    created.push(data);
    return { _id: "new-user-id", tokenVersion: 0, ...data };
  },
});

test("only the exact value \"true\" skips email verification", () => {
  assert.equal(isEmailVerificationSkipped({ SKIP_EMAIL_VERIFICATION: "true" }), true);
  for (const value of ["false", "", "TRUE", "1", "yes", undefined]) {
    assert.equal(isEmailVerificationSkipped({ SKIP_EMAIL_VERIFICATION: value }), false);
  }
});

test("SKIP_EMAIL_VERIFICATION=true registers a verified user who is signed in at once", async () => {
  const created = [];
  await withDemoSetup({ skip: "true", stubs: stubsForRegister(created) }, async () => {
    const response = createResponse();
    await register(registerRequest(), response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.requiresEmailVerification, false);
    assert.equal(response.body.user.email, "demo.customer@example.com");
    assert.ok(response.body.csrfToken);
    assert.ok(response.cookies.length > 0, "an access cookie is issued");
    assert.equal(created[0].emailVerified, true);
    assert.equal(created[0].emailVerificationTokenHash, undefined);
  });
});

test("SKIP_EMAIL_VERIFICATION=false keeps the normal verification flow", async () => {
  for (const skip of ["false", undefined]) {
    const created = [];
    await withDemoSetup({ skip, stubs: stubsForRegister(created) }, async () => {
      const response = createResponse();
      await register(registerRequest(), response);

      assert.equal(response.statusCode, 201);
      assert.equal(response.body.requiresEmailVerification, true);
      assert.equal(response.body.csrfToken, undefined);
      assert.equal(response.cookies.length, 0, "no session before verification");
      assert.equal(created[0].emailVerified, false);
      assert.ok(created[0].emailVerificationTokenHash);
      assert.ok(created[0].emailVerificationExpiresAt);
    });
  }
});

test("login blocks unverified accounts unless verification is skipped", async () => {
  const password = "unverified-password";
  const unverifiedUser = {
    _id: "unverified-user-id",
    name: "Unverified",
    email: "unverified@example.com",
    role: "customer",
    isActive: true,
    emailVerified: false,
    tokenVersion: 0,
    password: await bcrypt.hash(password, 4),
  };
  const stubs = {
    findOne: () => ({ select: async () => unverifiedUser }),
    updateOne: async () => ({ modifiedCount: 1 }),
  };
  const request = () => ({ headers: {}, body: { email: unverifiedUser.email, password } });

  await withDemoSetup({ skip: "false", stubs }, async () => {
    const response = createResponse();
    await login(request(), response);
    assert.equal(response.statusCode, 403);
    assert.equal(response.body.code, "EMAIL_NOT_VERIFIED");
  });

  await withDemoSetup({ skip: "true", stubs }, async () => {
    const response = createResponse();
    await login(request(), response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.user.email, unverifiedUser.email);
    assert.ok(response.cookies.length > 0);
  });
});
