import test from "node:test";
import assert from "node:assert/strict";
import Booking from "../src/models/Booking.js";
import { getMyHistory } from "../src/controllers/historyController.js";

for (const role of ["provider", "customer"]) {
  test(`complaint selector only queries the signed-in ${role}'s bookings, recent activity first`, async (t) => {
    const bookings = [{ _id: "booking", status: "confirmed" }];
    const populated = [];
    const find = t.mock.method(Booking, "find", () => ({
      select(fields) {
        for (const key of ["status", "startTime", "jobTitle", "agreedPrice"]) {
          assert.ok(fields.split(" ").includes(key));
        }
        return this;
      },
      populate(path, fields) { populated.push([path, fields]); return this; },
      sort(order) {
        assert.deepEqual(order, { updatedAt: -1, createdAt: -1, _id: -1 });
        return this;
      },
      lean: async () => bookings,
    }));
    const response = await getMyHistory({
      user: { _id: "self", role },
      query: { view: "complaint", customer: "other", provider: "other" },
    }, {
      status(code) { assert.equal(code, 200); return this; },
      json(data) { return data; },
    });
    assert.deepEqual(find.mock.calls[0].arguments, [{ [role]: "self" }]);
    assert.deepEqual(populated, [
      [role === "customer" ? "provider" : "customer", "name"],
      ["request", "title category"],
    ]);
    assert.deepEqual(response.bookings, bookings);
  });
}
