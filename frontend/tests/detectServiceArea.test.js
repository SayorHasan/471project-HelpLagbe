import test from "node:test";
import assert from "node:assert/strict";
import { SERVICE_AREAS } from "../src/constants/serviceOptions.js";
import { areaCenters, detectServiceArea } from "../src/utils/detectServiceArea.js";

test("every dropdown option matches English, Bengali and its centre", () => {
  const bengali = ["মধ্য বাড্ডা", "বনানী", "বসুন্ধরা", "ধানমন্ডি", "গুলশান-২",
    "মিরপুর ১০", "মহাখালী", "মোহাম্মদপুর", "মতিঝিল", "পুরান ঢাকা", "রামপুরা", "উত্তরা"];
  SERVICE_AREAS.forEach((area, i) => {
    const [lat, lng] = areaCenters[area];
    assert.equal(detectServiceArea(area.toUpperCase()), area);
    assert.equal(detectServiceArea(bengali[i]), area);
    assert.equal(detectServiceArea("Dhaka", { lat, lng }), area);
  });
});

test("structured locality wins over street names and nearest coordinates", () => {
  for (const key of ["suburb", "quarter", "neighbourhood", "city_district"]) {
    assert.equal(detectServiceArea({
      address: { [key]: "Uttar Badda" }, display_name: "Gulshan Link Road",
    }, { lat: 23.7925, lng: 90.4167 }), "Badda");
  }
  assert.equal(detectServiceArea("Middle Badda, Dhaka"), "Badda");
  assert.equal(detectServiceArea("Puran Dhaka"), "Old Dhaka");
  assert.equal(detectServiceArea("মীরপুর-১২"), "Mirpur");
  assert.equal(detectServiceArea("Uttaranchal"), "");
});

test("unknown addresses fall back only within five kilometres", () => {
  const [lat, lng] = areaCenters.Uttara;
  assert.equal(detectServiceArea(null, { lat: lat + 0.044, lng }), "Uttara");
  assert.equal(detectServiceArea(null, { lat: lat + 0.046, lng }), "");
  assert.equal(detectServiceArea(null, null), "");
});
