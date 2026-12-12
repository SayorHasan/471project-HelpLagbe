import test from "node:test";
import assert from "node:assert/strict";
import {
  reverseGeocode,
  searchAddresses,
} from "../src/services/nominatimService.js";

test("searches and reverse-geocodes through Nominatim with caching", async (t) => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url: new URL(url), options });
    if (new URL(url).pathname.endsWith("/search")) {
      return {
        ok: true,
        json: async () => [
          {
            place_id: 123,
            display_name: "Mirpur, Dhaka, Bangladesh",
            lat: "23.8103",
            lon: "90.4125",
          },
        ],
      };
    }
    return {
      ok: true,
      json: async () => ({ display_name: "Mirpur, Dhaka, Bangladesh" }),
    };
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const [addresses, concurrentAddresses] = await Promise.all([
    searchAddresses("  Mirpur   Dhaka "),
    searchAddresses("Mirpur Dhaka"),
  ]);
  assert.deepEqual(concurrentAddresses, addresses);
  assert.equal(addresses[0].lat, 23.8103);
  assert.equal(addresses[0].lon, 90.4125);
  assert.deepEqual(await searchAddresses("Mirpur Dhaka"), addresses);
  assert.deepEqual(
    await reverseGeocode({ lat: 23.8103, lng: 90.4125 }),
    { display_name: "Mirpur, Dhaka, Bangladesh" }
  );
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url.searchParams.get("countrycodes"), "bd");
  assert.match(requests[0].options.headers["User-Agent"], /^HelpLagbe\//);
});