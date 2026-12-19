import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before, beforeEach } from "node:test";
import jwt from "jsonwebtoken";

// Uploads are stored relative to the working folder, so use a temporary one.
const originalFolder = process.cwd();
const temporaryFolder = fs.mkdtempSync(path.join(os.tmpdir(), "job-photos-"));
process.chdir(temporaryFolder);
process.env.JWT_SECRET = "test-secret-for-job-photos";

const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/models/User.js");
const { default: Booking } = await import("../src/models/Booking.js");
const { default: ServiceRequest } = await import("../src/models/ServiceRequest.js");
const { hasForeignUploadedImage } = await import(
  "../src/controllers/serviceRequestController.js"
);

const evidence = `${randomUUID()}.png`;
const requestPhoto = `${randomUUID()}.png`;
const directPhoto = `${randomUUID()}.png`;
const hiredPhoto = `${randomUUID()}.png`;
const profilePhoto = `${randomUUID()}.png`;

const user = (_id, role, extra = {}) => ({
  _id,
  role,
  isActive: true,
  tokenVersion: 0,
  ...extra,
});
const approved = { providerVerification: "approved" };
const users = Object.fromEntries(
  [
    user("owner", "customer"),
    user("stranger", "customer"),
    user("hired", "provider", approved),
    user("other", "provider", approved),
    user("pending", "provider", { providerVerification: "pending" }),
    user("admin", "admin"),
  ].map((entry) => [entry._id, entry])
);

const url = (folder, name) => `/uploads/${folder}/${name}`;
const bookings = [
  {
    customer: "owner",
    provider: "hired",
    request: "hired-request",
    beforeImages: [],
    afterImages: [url("evidence", evidence)],
  },
];
const requests = [
  { _id: "open", customer: "owner", targetProvider: null, status: "active", referenceImages: [url("requests", requestPhoto)] },
  { _id: "direct", customer: "owner", targetProvider: "hired", status: "active", referenceImages: [url("requests", directPhoto)] },
  { _id: "hired-request", customer: "owner", targetProvider: null, status: "hired", referenceImages: [url("requests", hiredPhoto)] },
];

// Just enough of MongoDB's matching rules for the filters used here.
const matches = (document, filter) =>
  Object.entries(filter).every(([key, expected]) => {
    if (key === "$or") return expected.some((option) => matches(document, option));
    if (expected?.$in) return expected.$in.includes(document[key]);
    return Array.isArray(document[key])
      ? document[key].includes(expected)
      : document[key] === expected;
  });

let server;
before(async () => {
  for (const [folder, name] of [
    ["evidence", evidence],
    ["requests", requestPhoto],
    ["requests", directPhoto],
    ["requests", hiredPhoto],
    ["profile", profilePhoto],
  ]) {
    fs.writeFileSync(path.join("uploads", folder, name), "photo");
  }
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
});
beforeEach(() => {
  User.findById = async (id) => users[id];
  Booking.exists = async (filter) => bookings.find((item) => matches(item, filter)) || null;
  Booking.distinct = async (key, filter) =>
    bookings.filter((item) => matches(item, filter)).map((item) => item[key]);
  ServiceRequest.exists = async (filter) =>
    requests.find((item) => matches(item, filter)) || null;
});
after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  process.chdir(originalFolder);
  fs.rmSync(temporaryFolder, { recursive: true, force: true });
});

const getPhoto = (photoUrl, userId) => {
  const token =
    userId && jwt.sign({ id: userId, tokenVersion: 0 }, process.env.JWT_SECRET);
  return fetch(`http://127.0.0.1:${server.address().port}${photoUrl}`, {
    headers: token ? { cookie: `helplagbe_access=${token}` } : {},
  });
};
const statusesFor = async (photoUrl) => {
  const result = {};
  for (const id of [undefined, ...Object.keys(users)]) {
    result[id || "visitor"] = (await getPhoto(photoUrl, id)).status;
  }
  return result;
};

test("work evidence is visible only to the booking's two people and admins", async () => {
  assert.deepEqual(await statusesFor(url("evidence", evidence)), {
    visitor: 401, owner: 200, stranger: 404, hired: 200, other: 404, pending: 404, admin: 200,
  });
});

test("open request photos are visible to the owner, approved providers and admins", async () => {
  assert.deepEqual(await statusesFor(url("requests", requestPhoto)), {
    visitor: 401, owner: 200, stranger: 404, hired: 200, other: 200, pending: 404, admin: 200,
  });
});

test("direct and already hired request photos exclude other providers", async () => {
  for (const photo of [directPhoto, hiredPhoto]) {
    assert.deepEqual(await statusesFor(url("requests", photo)), {
      visitor: 401, owner: 200, stranger: 404, hired: 200, other: 404, pending: 404, admin: 200,
    });
  }
});

test("job photos are rechecked on every view and unknown names are not found", async () => {
  const response = await getPhoto(url("evidence", evidence), "owner");
  assert.equal(response.headers.get("cache-control"), "private, no-cache");
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(await response.text(), "photo");

  for (const name of [`${randomUUID()}.png`, "..%2Frequests%2Fa.png", "a.png"]) {
    assert.equal((await getPhoto(url("evidence", name), "admin")).status, 404);
  }
});

test("profile photos stay public", async () => {
  assert.equal((await getPhoto(url("profile", profilePhoto))).status, 200);
});

test("uploaded photos cannot be borrowed from another request", () => {
  const own = url("requests", requestPhoto);
  const foreign = url("requests", directPhoto);
  assert.equal(hasForeignUploadedImage([own], [own]), false);
  assert.equal(hasForeignUploadedImage(["https://example.com/a.png"]), false);
  assert.equal(hasForeignUploadedImage(undefined), false);
  assert.equal(hasForeignUploadedImage([own, foreign], [own]), true);
  assert.equal(hasForeignUploadedImage([` ${foreign}`]), true);
});
