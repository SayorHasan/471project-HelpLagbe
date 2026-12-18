import test from "node:test";
import assert from "node:assert/strict";
import {
  canProviderAccessRequest,
  providerMatchesRequest,
  providerRequestVisibility,
} from "../src/utils/directRequests.js";
import { activeBookingByProvider, directRequestPath } from "../../frontend/src/utils/professionalContact.js";

const providerId = "0123456789abcdef01234567";
const otherId = "abcdef0123456789abcdef01";
const provider = {
  role: "provider", providerVerification: "approved", isActive: true,
  serviceCategories: ["Electrical"], serviceAreas: ["Mirpur"],
};

test("direct requests are visible only to their selected professional", () => {
  const request = { targetProvider: providerId };
  assert.equal(canProviderAccessRequest(request, providerId), true);
  assert.equal(canProviderAccessRequest(request, otherId), false);
  assert.deepEqual(providerRequestVisibility(providerId), {
    $or: [{ targetProvider: null }, { targetProvider: providerId }],
  });
});

test("legacy and public requests remain available", () => {
  assert.equal(canProviderAccessRequest({}, providerId), true);
  assert.equal(canProviderAccessRequest({ targetProvider: null }, otherId), true);
  assert.equal(canProviderAccessRequest(null, providerId), false);
});

test("direct request category and area must match an active approved provider", () => {
  const request = { category: "Electrical", area: "Mirpur" };
  assert.equal(providerMatchesRequest(provider, request), true);
  assert.equal(
    providerMatchesRequest(provider, { ...request, area: "Mirpur-10, Dhaka" }),
    true
  );
  for (const change of [{ isActive: false }, { providerVerification: "pending" }, { role: "customer" }, { serviceCategories: ["Plumbing"] }, { serviceAreas: ["Gulshan"] }]) {
    assert.equal(providerMatchesRequest({ ...provider, ...change }, request), false);
  }
  assert.equal(providerMatchesRequest(null, request), false);
  assert.equal(providerMatchesRequest(provider, { category: "Electrical" }), false);
});

test("chat only links active confirmed bookings with the selected provider", () => {
  const bookings = [
    { _id: "booked", provider: { _id: providerId }, status: "confirmed", startTime: "2026-12-19" },
    { _id: "completed", provider: { _id: otherId }, status: "completed", startTime: "2026-12-19" },
    { _id: "ongoing", provider: providerId, status: "in-progress", startTime: "2026-12-20" },
    { _id: "cancelled", provider: otherId, status: "cancelled", startTime: "2026-12-19" },
  ];
  const result = activeBookingByProvider(bookings);
  assert.equal(result.get(providerId), "ongoing");
  assert.equal(result.has(otherId), false);
  assert.equal(bookings[0]._id, "booked");
});

test("request links preserve a specific provider and optional search filters", () => {
  const path = directRequestPath(providerId, "AC Repair", "Mirpur");
  const url = new URL(path, "http://localhost");
  assert.equal(url.pathname, "/customer/requests/new");
  assert.equal(url.searchParams.get("provider"), providerId);
  assert.equal(url.searchParams.get("category"), "AC Repair");
  assert.equal(url.searchParams.get("area"), "Mirpur");
});
