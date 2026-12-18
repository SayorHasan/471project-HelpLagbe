import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import {
  createAccountToken,
  hashAccountToken,
  isValidAccountToken,
} from "../src/utils/accountTokens.js";
import {
  generateAccessToken,
  isCurrentTokenVersion,
} from "../src/utils/accessToken.js";

test("account action tokens are random, fixed-size, and stored as hashes", () => {
  const first = createAccountToken();
  const second = createAccountToken();

  assert.match(first, /^[\da-f]{64}$/);
  assert.notEqual(first, second);
  assert.equal(isValidAccountToken(first), true);
  assert.equal(isValidAccountToken("short"), false);
  assert.notEqual(hashAccountToken(first), first);
});

test("access tokens include revocation version and last no longer than one hour", () => {
  const previousLifetime = process.env.JWT_EXPIRES_IN;
  const previousSecret = process.env.JWT_SECRET;
  const previousConsoleError = console.error;
  process.env.JWT_EXPIRES_IN = "7d";
  process.env.JWT_SECRET = "test-secret-for-token-expiry";
  console.error = () => {};

  try {
    const token = generateAccessToken({
      _id: "user-1",
      role: "customer",
      tokenVersion: 3,
    });

    test("legacy tokens without a version claim are rejected", () => {
      assert.equal(isCurrentTokenVersion({}, { tokenVersion: 1 }), false);
      assert.equal(
        isCurrentTokenVersion({ tokenVersion: 1 }, { tokenVersion: 1 }),
        true
      );
      assert.equal(
        isCurrentTokenVersion({ tokenVersion: 0 }, { tokenVersion: 1 }),
        false
      );
    });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    assert.equal(decoded.tokenVersion, 3);
    assert.ok(decoded.exp - decoded.iat <= 60 * 60);
  } finally {
    if (previousLifetime === undefined) delete process.env.JWT_EXPIRES_IN;
    else process.env.JWT_EXPIRES_IN = previousLifetime;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    console.error = previousConsoleError;
  }
});
