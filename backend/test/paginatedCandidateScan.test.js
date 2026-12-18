import assert from "node:assert/strict";
import test from "node:test";
import { collectPaginatedCandidates } from "../src/utils/paginatedCandidateScan.js";

const createCursorFactory = (candidates, onCreate = () => {}) => () => {
  onCreate();
  return (async function* cursor() {
    yield* candidates;
  })();
};

test("fuzzy candidate scans rank across bounded batches and keep stable ties", async () => {
  const candidates = [
    { id: "first-low", score: 2, eligible: true },
    { id: "first-high", score: 4, eligible: true },
    { id: "excluded", score: 8, eligible: false },
    { id: "middle", score: 3, eligible: true },
    { id: "second-high", score: 4, eligible: true },
    { id: "second-low", score: 2, eligible: true },
  ];
  let cursorCount = 0;
  let maxBatchSize = 0;

  const result = await collectPaginatedCandidates({
    createCursor: createCursorFactory(candidates, () => {
      cursorCount += 1;
    }),
    filterBatch: async (batch) => {
      maxBatchSize = Math.max(maxBatchSize, batch.length);
      return batch.filter((candidate) => candidate.eligible);
    },
    score: (candidate) => candidate.score,
    skip: 2,
    limit: 2,
    batchSize: 2,
  });

  assert.deepEqual(result, {
    items: [{ id: "middle", score: 3, eligible: true }, { id: "first-low", score: 2, eligible: true }],
    total: 5,
  });
  assert.equal(cursorCount, 2);
  assert.equal(maxBatchSize, 2);
});

test("filtered scans count all matches while retaining only the requested page", async () => {
  const candidates = Array.from({ length: 7 }, (_, index) => ({
    id: index,
    eligible: index % 2 === 0,
  }));
  let maxBatchSize = 0;

  const result = await collectPaginatedCandidates({
    createCursor: createCursorFactory(candidates),
    filterBatch: async (batch) => {
      maxBatchSize = Math.max(maxBatchSize, batch.length);
      return batch.filter((candidate) => candidate.eligible);
    },
    skip: 1,
    limit: 2,
    batchSize: 3,
  });

  assert.deepEqual(result, {
    items: [{ id: 2, eligible: true }, { id: 4, eligible: true }],
    total: 4,
  });
  assert.equal(maxBatchSize, 3);
});
