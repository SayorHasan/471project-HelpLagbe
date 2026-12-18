import assert from "node:assert/strict";
import test from "node:test";
import {
  createComplaintSlaDueAt,
  getComplaintSla,
} from "../src/utils/complaintSla.js";

test("complaint resolution SLA is due 24 hours after filing", () => {
  const createdAt = new Date("2026-12-19T00:00:00.000Z");
  assert.equal(
    createComplaintSlaDueAt(createdAt).toISOString(),
    "2026-12-20T00:00:00.000Z"
  );
});

test("complaint SLA distinguishes on-track, overdue, met, and breached cases", () => {
  const dueAt = new Date("2026-12-20T00:00:00.000Z");
  assert.equal(
    getComplaintSla(
      { status: "open", slaDueAt: dueAt },
      new Date("2026-12-19T23:59:00.000Z")
    ).status,
    "on_track"
  );
  assert.equal(
    getComplaintSla(
      { status: "in-review", slaDueAt: dueAt },
      new Date("2026-12-20T00:01:00.000Z")
    ).status,
    "overdue"
  );
  assert.equal(
    getComplaintSla({
      status: "resolved",
      slaDueAt: dueAt,
      slaCompletedAt: new Date("2026-12-19T23:00:00.000Z"),
    }).status,
    "met"
  );
  assert.equal(
    getComplaintSla({
      status: "rejected",
      slaDueAt: dueAt,
      slaCompletedAt: new Date("2026-12-20T01:00:00.000Z"),
    }).status,
    "breached"
  );
});

test("legacy complaints without an SLA deadline are marked untracked", () => {
  assert.equal(getComplaintSla({ status: "resolved" }).status, "not_tracked");
});
