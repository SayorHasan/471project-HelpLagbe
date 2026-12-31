import test from "node:test";
import assert from "node:assert/strict";
import SuspendedIdentity from "../src/models/SuspendedIdentity.js";
import User from "../src/models/User.js";
import { register, login } from "../src/controllers/authController.js";
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME } from "../src/utils/authCookies.js";

function response() {
  return {
    cookies: {},
    cookie(name, value) { this.cookies[name] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
}

test("email verification is skipped only with the exact demo toggle", async t => {
  const env = { ...process.env };
  t.after(() => {
    for (const key of ["SKIP_EMAIL_VERIFICATION","JWT_SECRET","FRONTEND_URL"]) {
      if (env[key] === undefined) delete process.env[key];
      else process.env[key] = env[key];
    }
  });
  process.env.JWT_SECRET = "local-only-test-secret";
  // Force the normal account email path to log a delivery failure without a network call.
  process.env.FRONTEND_URL = "invalid origin";
  const logged = t.mock.method(console,"error", () => {});
  t.mock.method(SuspendedIdentity, "find", () => ({select: () => ({lean: async () => []})}));
  const users = new Map();
  t.mock.method(User,"findOne",({email}) => {
    const result = Promise.resolve(users.get(email));
    result.select = () => result;
    return result;
  });
  t.mock.method(User,"create",async fields => {
    const record = new User(fields);
    await record.validate();
    users.set(fields.email, record);
    return record;
  });
  const request = email => ({ headers:{}, body:{ name:"Demo", email, password:"demo-password-123" } });
  const standard = request("standard@example.test");
  const demo = request("demo@example.test");
  process.env.SKIP_EMAIL_VERIFICATION = "false";
  const normal = response();
  await register(standard,normal);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(normal.code,201);
  assert.equal(normal.body.requiresEmailVerification,true);
  assert.ok(logged.mock.callCount() > 0);
  const before = logged.mock.callCount();
  const unverified = users.get(standard.body.email);
  assert.equal(unverified.emailVerified,false);
  assert.ok(unverified.emailVerificationTokenHash);
  assert.ok(unverified.emailVerificationExpiresAt > new Date());
  assert.equal(normal.cookies[ACCESS_COOKIE_NAME],undefined);

  process.env.SKIP_EMAIL_VERIFICATION = "true";
  const signedIn = response();
  await register(demo,signedIn);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(signedIn.code,201);
  assert.equal(signedIn.body.requiresEmailVerification,false);
  assert.equal(signedIn.body.emailSent,false);
  assert.equal(logged.mock.callCount(),before);
  assert.ok(signedIn.cookies[ACCESS_COOKIE_NAME]);
  assert.equal(signedIn.cookies[CSRF_COOKIE_NAME],signedIn.body.csrfToken);
  assert.equal(signedIn.body.user.emailVerified,true);
  const created = users.get(demo.body.email);
  assert.equal(created.emailVerified,true);
  assert.equal(created.emailVerificationTokenHash,undefined);
  assert.equal(created.emailVerificationExpiresAt,undefined);
  const allowed = response();
  await login(standard,allowed);
  assert.equal(allowed.code,200);
  assert.equal(unverified.emailVerified,false);
  const wrong = response();
  await login({headers:{},body:{ ...standard.body,password:"wrong" }},wrong);
  assert.equal(wrong.code,401);
  for (const flag of ["false","TRUE",undefined]) {
    if (flag === undefined) delete process.env.SKIP_EMAIL_VERIFICATION;
    else process.env.SKIP_EMAIL_VERIFICATION = flag;
    const blocked = response();
    await login(standard,blocked);
    assert.equal(blocked.code,403);
    assert.equal(blocked.body.code,"EMAIL_NOT_VERIFIED");
  }
});
