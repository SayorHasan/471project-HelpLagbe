import assert from "node:assert/strict";
import test from "node:test";
import { getClientOrigin } from "../src/utils/clientOrigin.js";

test("client origin defaults safely for local development and fails closed in production", () => {
  const previousFrontendUrl = process.env.FRONTEND_URL;
  const previousClientUrl = process.env.CLIENT_URL;
  const previousNodeEnv = process.env.NODE_ENV;

  try {
    delete process.env.FRONTEND_URL;
    delete process.env.CLIENT_URL;
    process.env.NODE_ENV = "development";
    assert.equal(getClientOrigin(), "http://localhost:5173");

    process.env.NODE_ENV = "production";
    assert.equal(getClientOrigin(), false);

    process.env.CLIENT_URL = "https://app.example.com/path";
    assert.equal(getClientOrigin(), "https://app.example.com");

    process.env.FRONTEND_URL = "https://frontend.example.com/path";
    assert.equal(getClientOrigin(), "https://frontend.example.com");
  } finally {
    if (previousFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previousFrontendUrl;
    if (previousClientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = previousClientUrl;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});
