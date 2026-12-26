import test from "node:test";
import assert from "node:assert/strict";
import { searchAddresses, reverseGeocode } from "../src/services/nominatimService.js";

test("both geocoding routes request English and retain structured address data", async (t) => {
  const result = {
    lat: "23.78", lon: "90.43", place_id: 1,
    display_name: "Dhaka", address: { suburb: "Middle Badda" },
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname, searchParams } = new URL(url);
    assert.equal(searchParams.get("accept-language"), "en");
    assert.equal(searchParams.get("addressdetails"), "1");
    return Response.json(pathname === "/search" ? [result] : result);
  });
  const [match] = await searchAddresses("Dhaka");
  assert.deepEqual(match.address, result.address);
  const reverse = await reverseGeocode({ lat: match.lat, lng: match.lon });
  assert.deepEqual(reverse.address, result.address);
  assert.equal(reverse.display_name, result.display_name);
});
