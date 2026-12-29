import test from "node:test";
import assert from "node:assert/strict";
import { directoryFilters } from "../src/utils/directoryFilters.js";
import { collectPaginatedCandidates } from "../src/utils/paginatedCandidateScan.js";

const now = new Date("2030-01-01T00:00:00Z");

test("directory checks a whole future visit in Dhaka and retains the original now window", () => {
  const visit = directoryFilters({start:"2030-01-01T10:00",duration:"90"},now);
  assert.equal(visit.from.toISOString(), "2030-01-01T04:00:00.000Z");
  assert.equal(visit.end.toISOString(), "2030-01-01T05:30:00.000Z");
  assert.equal(directoryFilters({},now).end - now, 1800000);
});

test("ambiguous visit, budget and sorting options are rejected", () => {
  for (const query of [
    {start:"2029-12-31T20:00"}, {start:"2030-02-30T09:00"}, {duration:"30"},
    {start:"2030-01-02T08:00",availableNow:"true"}, {packages:["true"]},
    {maxPrice:"600"}, {category:"Cleaning",maxPrice:"-2"}, {sort:"unknown"},
  ]) assert.ok(directoryFilters(query, now).error);
});

test("per-job cap and package must each match the selected service", () => {
  const {filter,score} = directoryFilters({category:"Cleaning", packages:"true", sort:"price", maxPrice:"800"});
  assert.deepEqual(filter.serviceCharges.$elemMatch, { category:"Cleaning", unit:"per job", amount:{$gt:0,$lte:800} });
  assert.equal(filter.servicePackages.$elemMatch.category, "Cleaning");
  assert.equal(score({serviceCharges:[
    {category:"Cleaning",unit:"per hour",amount:100}, {category:"Painting",unit:"per job",amount:50},
    {category:"Cleaning",unit:"per job",amount:600},
  ]}), 1/600);
});

test("review sorts run across batches before pagination and retain new professionals", async () => {
  const rows = [[0,0],[4,40],[5,2]].map(([averageRating,reviewCount])=>({rating:{averageRating,reviewCount}}));
  for (const [sort, first] of [["rating",2],["reviews",1]]) {
    const options = {createCursor:()=>rows,filterBatch:batch=>batch,score:directoryFilters({sort}).score,
      batchSize:1, limit:1};
    const page = await collectPaginatedCandidates({...options,skip:0});
    assert.equal(page.total,3);
    assert.equal(page.items[0],rows[first]);
    assert.equal((await collectPaginatedCandidates({...options,skip:2})).items[0],rows[0]);
  }
});
