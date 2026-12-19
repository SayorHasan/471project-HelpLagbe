import test from "node:test";
import assert from "node:assert/strict";
import { serializeAuthUser } from "../src/utils/authUser.js";
import profileRoutes from "../src/routes/profileRoutes.js";

test("login and /auth/me share one user shape that includes the profile photo", () => {
  const user = {
    _id: "u1",
    name: "Sam",
    email: "sam@example.test",
    role: "customer",
    phone: "01711111111",
    profileImage: "/api/images/abc",
    createdAt: new Date(0),
    password: "never-returned",
  };

  const shaped = serializeAuthUser(user);

  assert.equal(shaped.profileImage, "/api/images/abc");
  assert.equal(shaped.id, "u1");
  assert.equal("password" in shaped, false);
  assert.equal(serializeAuthUser({ ...user, profileImage: undefined }).profileImage, "");
});

test("a profile photo can be uploaded and removed by the signed-in user", () => {
  const photoRoutes = profileRoutes.stack
    .filter((layer) => layer.route?.path === "/me/photo")
    .map((layer) => Object.keys(layer.route.methods)[0])
    .sort();

  assert.deepEqual(photoRoutes, ["delete", "post"]);
});
