import test from "node:test";
import assert from "node:assert/strict";
import { earningsSummary } from "../src/pages/provider/earningsSummary.js";

test("Dhaka day and month boundaries, cash, refunds and eligible online funds", () => {
  const paid = { status: "completed", paymentStatus: "paid", paymentPaidAt: "2026-01-31T18:00:00Z",
    paymentAmount: 100.25, paymentMethod: "card" };
  const result = earningsSummary([
    paid, { ...paid, paymentMethod: "cash" }, { ...paid, refund: { status: "refunded" } },
    { ...paid, refund: { status: "requested" } }, { ...paid, payout: { status: "requested" } },
    { ...paid, paymentPaidAt: "2026-01-31T17:59:59Z", payout: { status: "paid", amount: 95, commission: 5.25 } },
    { ...paid, status: "cancelled" }, { status: "completed", agreedPrice: 150, paymentStatus: "unpaid" },
  ], new Date("2026-02-01T01:00Z"));
  assert.equal(result.daily, 40100);
  assert.equal(result.monthly, 40100);
  assert.equal(result.available, 10025);
  assert.equal(result.fees, 525);
  assert.equal(result.due, 15000);
  assert.equal(result.refunded, 10025);
  assert.equal(result.payouts, 9500);
});
