import assert from "node:assert/strict";
import test from "node:test";
import {
  canSubmitQuotationRevision,
  canRespondToQuotation,
  getLatestQuotationOffer,
  getQuotationOffers,
  isDifferentFromDeclinedPrice,
  isRequestOpenForRevision,
  normalizeDeclineReason,
} from "../src/utils/quotationOffers.js";

const request = {
  status: "active",
  customer: "customer-1",
};

const quotation = {
  status: "pending",
  provider: "provider-1",
  price: 2500,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  offers: [
    {
      price: 2500,
      proposedBy: "provider-1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    },
  ],
};

test("legacy quotations retain their original price as the initial offer", () => {
  const legacyQuotation = { ...quotation, offers: [] };
  assert.equal(getQuotationOffers(legacyQuotation).length, 1);
  assert.equal(getLatestQuotationOffer(legacyQuotation).price, 2500);
  assert.equal(
    getLatestQuotationOffer(legacyQuotation).proposedBy,
    "provider-1"
  );
});

test("only the other participant can respond to the latest offer", () => {
  assert.equal(
    canRespondToQuotation({
      quotation,
      serviceRequest: request,
      user: { _id: "customer-1", role: "customer" },
    }),
    true
  );
  assert.equal(
    canRespondToQuotation({
      quotation,
      serviceRequest: request,
      user: { _id: "provider-1", role: "provider" },
    }),
    false
  );
});

test("counteroffer turn changes to the other participant", () => {
  const counteredQuotation = {
    ...quotation,
    price: 2300,
    offers: [
      ...quotation.offers,
      {
        price: 2300,
        proposedBy: "customer-1",
        createdAt: new Date(),
      },
    ],
  };
  assert.equal(
    getLatestQuotationOffer(counteredQuotation).price,
    2300
  );
  assert.equal(
    canRespondToQuotation({
      quotation: counteredQuotation,
      serviceRequest: request,
      user: { _id: "provider-1", role: "provider" },
    }),
    true
  );
  assert.equal(
    canRespondToQuotation({
      quotation: counteredQuotation,
      serviceRequest: request,
      user: { _id: "customer-1", role: "customer" },
    }),
    false
  );
});

test("nonparticipants and closed quotations cannot respond", () => {
  assert.equal(
    canRespondToQuotation({
      quotation,
      serviceRequest: request,
      user: { _id: "other-user", role: "customer" },
    }),
    false
  );
  assert.equal(
    canRespondToQuotation({
      quotation: { ...quotation, status: "closed" },
      serviceRequest: request,
      user: { _id: "customer-1", role: "customer" },
    }),
    false
  );
});

test("decline reasons are trimmed and whitespace-only reasons are rejected", () => {
  assert.equal(normalizeDeclineReason("  Price too high  "), "Price too high");
  assert.equal(normalizeDeclineReason(" \n\t "), null);
  assert.equal(normalizeDeclineReason("x".repeat(501)), null);
});

test("revisions require an open future request and an unused attempt", () => {
  const now = new Date("2026-01-01T00:00:00.000Z");
  const futureRequest = {
    status: "active",
    preferredStart: new Date("2026-01-02T00:00:00.000Z"),
  };
  const declinedQuotation = {
    status: "counter_declined",
    revisionCount: 2,
  };
  assert.equal(
    canSubmitQuotationRevision(declinedQuotation, futureRequest, now),
    true
  );
  assert.equal(
    canSubmitQuotationRevision(
      declinedQuotation,
      { ...futureRequest, status: "hired" },
      now
    ),
    false
  );
  assert.equal(
    isRequestOpenForRevision(
      { ...futureRequest, preferredStart: new Date("2025-12-31T23:59:59.000Z") },
      now
    ),
    false
  );
  assert.equal(
    canSubmitQuotationRevision(
      { ...declinedQuotation, status: "terms_updated" },
      { ...futureRequest, progressStatus: "completed" },
      now
    ),
    false
  );
  assert.equal(
    canSubmitQuotationRevision(
      { ...declinedQuotation, revisionCount: 3 },
      futureRequest,
      now
    ),
    false
  );
});

test("a provider cannot repeat the exact price the customer declined", () => {
  assert.equal(
    isDifferentFromDeclinedPrice({ declinedPrice: 2500 }, 2500),
    false
  );
  assert.equal(
    isDifferentFromDeclinedPrice({ declinedPrice: 2500 }, 2499),
    true
  );
});
