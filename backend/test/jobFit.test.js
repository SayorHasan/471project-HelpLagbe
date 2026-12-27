import test from "node:test";
import assert from "node:assert/strict";
import { conflicts, reachable, score, shortlist } from "../src/utils/jobFit.js";

test("buffer boundary and Dhaka daily capacity include completed jobs but exclude cancellations", () => {
  const start = new Date("2030-05-01T18:20Z");
  const end = new Date("2030-05-01T19:20Z");
  const job = { startTime: new Date("2030-05-01T17:00Z"), endTime: new Date("2030-05-01T18:00Z") };
  assert.equal(conflicts({ bufferMinutes: 21 }, [job], start, end), true);
  assert.equal(conflicts({ bufferMinutes: 20 }, [job], start, end), false);
  assert.equal(conflicts({ dailyLimit: 1 }, [job], start, end), false);
  job.startTime = new Date("2030-05-01T18:00Z");
  job.status = "completed";
  assert.equal(conflicts({ dailyLimit: 1 }, [job], start, end), true);
  job.status = "cancelled";
  assert.equal(conflicts({ dailyLimit: 1 }, [job], start, end), false);
});

test("radius and offline filters precede scoring", () => {
  const provider = { serviceLocation: { lat: 23.78, lng: 90.42 } };
  const request = { coordinates: { lat: 23.80, lng: 90.42 } };
  assert.equal(reachable({ online: false }, provider, request), false);
  assert.equal(reachable({ radiusKm: 1 }, provider, request), false);
  assert.equal(reachable({ radiusKm: 3 }, provider, request), true);
  assert.equal(reachable({ radiusKm: 3 }, {}, request), false);
});

test("six weighted factors total 100 and reserve a place for newcomers", () => {
  const pin = { lat: 23.78, lng: 90.42 };
  const provider = { skills: ["oven"], serviceLocation: pin, serviceCharges: [{ category: "Cleaning", amount: 500, unit: "per job" }] };
  const job = { category: "Cleaning", title: "Clean oven", coordinates: pin, budget: 500 };
  const stats = { rating: 5, completion: 1, minutes: 0 };
  assert.equal(score(provider, job, stats), 100);
  assert.equal(score(provider, job, { ...stats, rating: 0, completion: 0, minutes: 60 }), 60);
  const rows = Array.from({ length: 7 }, (_,i) => ({ _id: i, score: 95-i, jobs: 6-i }));
  assert.deepEqual(shortlist(rows).map(p => p._id), [0,1,2,3,4]);
  rows[4].jobs = 5;
  assert.deepEqual(shortlist(rows).map(p => p._id), [0,1,2,3,5]);
});
