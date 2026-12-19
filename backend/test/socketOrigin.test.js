import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import { io as connectClient } from "socket.io-client";
import User from "../src/models/User.js";
import { closeRealtime, initializeRealtime } from "../src/realtime.js";

const APP_ORIGIN = "https://app.example.test";

// Connects with a valid login cookie and the given Origin header.
const connect = (port, token, transport, origin) =>
  new Promise((resolve) => {
    const socket = connectClient(`http://127.0.0.1:${port}`, {
      forceNew: true,
      reconnection: false,
      transports: [transport],
      extraHeaders: {
        cookie: `helplagbe_access=${token}`,
        ...(origin && { origin }),
      },
    });
    const finish = (result) => {
      socket.disconnect();
      resolve(result);
    };
    socket.once("connect", () => finish("connected"));
    socket.once("connect_error", () => finish("refused"));
  });

test("live connections are accepted only from the HelpLagbe site", async () => {
  const envKeys = ["FRONTEND_URL", "CLIENT_URL", "JWT_SECRET", "REDIS_URL"];
  const previousEnv = Object.fromEntries(
    envKeys.map((key) => [key, process.env[key]])
  );
  const originalFindById = User.findById;

  delete process.env.FRONTEND_URL;
  delete process.env.REDIS_URL;
  process.env.CLIENT_URL = `${APP_ORIGIN}/`;
  process.env.JWT_SECRET = "test-secret-for-socket-origin";

  const userId = "64b000000000000000000001";
  User.findById = () => ({
    select: async () => ({
      _id: userId,
      role: "customer",
      isActive: true,
      serviceAreas: [],
      tokenVersion: 0,
    }),
  });
  const token = jwt.sign(
    { id: userId, tokenVersion: 0 },
    process.env.JWT_SECRET,
    { expiresIn: "5m" }
  );
  const server = createServer();

  try {
    await initializeRealtime(server);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();

    for (const transport of ["websocket", "polling"]) {
      const attempt = (origin) => connect(port, token, transport, origin);
      assert.equal(await attempt(APP_ORIGIN), "connected", transport);
      assert.equal(await attempt(undefined), "connected", transport);
      for (const origin of [
        "https://evil.example",
        `${APP_ORIGIN}.evil.example`,
        "http://app.example.test",
        "null",
      ]) {
        assert.equal(await attempt(origin), "refused", `${transport} ${origin}`);
      }
    }
  } finally {
    await closeRealtime();
    User.findById = originalFindById;
    for (const key of envKeys) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
  }
});
