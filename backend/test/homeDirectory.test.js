import test from "node:test";
import assert from "node:assert/strict";
import { searchProfessionals } from "../src/controllers/professionalController.js";
import User from "../src/models/User.js";
import Booking from "../src/models/Booking.js";
import Review from "../src/models/Review.js";

test("landing directory filters approved local pros and counts completed bookings independently of ratings", async (t) => {
  const providers = [{ _id: "p1", name: "Ali" }, { _id: "p2", name: "Tara" }];
  const find = t.mock.method(User, "find", () => ({
    select(fields) {
      assert.doesNotMatch(fields, /phone|email|verificationDocument/);
      return this;
    },
    sort() { return this; },
    skip(value) { assert.equal(value, 2); return this; },
    limit(value) { assert.equal(value, 2); return this; },
    lean: async () => providers,
  }));
  t.mock.method(User, "countDocuments", async () => 4);
  t.mock.method(Review, "aggregate", async () => [{ _id: "p1", averageRating: 4.5, reviewCount: 2 }]);
  const jobs = t.mock.method(Booking, "aggregate", async () => [{ _id: "p1", count: 9 }]);
  const response = await searchProfessionals({
    query: { area: "Badda", view: "home", page: "2", limit: "2" },
  }, { json: (body) => body });
  const [filter] = find.mock.calls[0].arguments;
  assert.equal(filter.role, "provider");
  assert.equal(filter.providerVerification, "approved");
  assert.equal(filter.isActive, true);
  assert.ok(filter.serviceAreas.$in.some((pattern) => pattern.test("Badda")));
  assert.deepEqual(jobs.mock.calls[0].arguments[0][0].$match, {
    provider: { $in: ["p1", "p2"] }, status: "completed",
  });
  assert.equal(response.totalPages, 2);
  assert.equal(response.professionals[0].rating.reviewCount, 2);
  assert.equal(response.professionals[0].completedJobs, 9);
  assert.equal(response.professionals[1].completedJobs, 0);
});
