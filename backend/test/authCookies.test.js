import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  hasValidCsrfToken,
  setAuthCookies,
} from "../src/utils/authCookies.js";

test("CSRF validation requires a matching cookie and request header", () => {
  const token = "a".repeat(64);
  const request = {
    headers: { cookie: `${CSRF_COOKIE_NAME}=${token}` },
    get: (name) => (name === "x-csrf-token" ? token : undefined),
  };

  assert.equal(hasValidCsrfToken(request), true);
  assert.equal(
    hasValidCsrfToken({
      ...request,
      get: () => `${token.slice(0, -1)}b`,
    }),
    false
  );
  assert.equal(
    hasValidCsrfToken({
      ...request,
      headers: { cookie: "" },
    }),
    false
  );
});

test("access cookie is HttpOnly while the CSRF cookie is readable", () => {
  const cookies = new Map();
  const response = {
    cookie: (name, value, options) => cookies.set(name, { value, options }),
  };

  setAuthCookies(response, "access-token", "csrf-token");

  assert.equal(cookies.get(ACCESS_COOKIE_NAME).options.httpOnly, true);
  assert.equal(cookies.get(CSRF_COOKIE_NAME).options.httpOnly, false);
  assert.equal(cookies.get(CSRF_COOKIE_NAME).value, "csrf-token");
});
