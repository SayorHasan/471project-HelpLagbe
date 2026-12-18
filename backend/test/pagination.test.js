import assert from "node:assert/strict";
import test from "node:test";
import {
  paginationMetadata,
  parsePagination,
} from "../src/utils/pagination.js";

test("pagination uses page 1 and limit 20 by default", () => {
  assert.deepEqual(parsePagination({}), {
    page: 1,
    limit: 20,
    skip: 0,
  });
});

test("pagination caps the requested limit and calculates the offset", () => {
  assert.deepEqual(parsePagination({ page: "3", limit: "500" }), {
    page: 3,
    limit: 100,
    skip: 200,
  });
  assert.deepEqual(paginationMetadata(3, 20, 42), {
    total: 42,
    page: 3,
    totalPages: 3,
  });
});

test("pagination rejects invalid or unsafe page and limit values", () => {
  assert.ok(parsePagination({ page: "0" }).error);
  assert.ok(parsePagination({ limit: "1.5" }).error);
  assert.ok(parsePagination({ page: "9007199254740991" }).error);
});
