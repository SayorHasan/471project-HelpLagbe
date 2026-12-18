import assert from "node:assert/strict";
import test from "node:test";
import { writeActiveRequestWithQuotationLock } from "../src/utils/requestWriteLock.js";

const createHarness = () => {
  const request = {
    _id: "request-1",
    customer: "customer-1",
    status: "active",
    title: "Original terms",
    quotationRevisionVersion: 0,
  };
  const quotations = [];
  let transactionTail = Promise.resolve();
  const session = {
    withTransaction: async (operation) => {
      const previous = transactionTail;
      let release;
      transactionTail = new Promise((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        return await operation();
      } finally {
        release();
      }
    },
  };
  const model = {
    findOneAndUpdate: async (filter, update, options) => {
      assert.equal(options.session, session);
      if (
        request._id !== filter._id ||
        request.customer !== filter.customer ||
        request.status !== filter.status
      ) {
        return null;
      }

      Object.assign(request, update.$set);
      for (const [field, value] of Object.entries(update.$inc || {})) {
        request[field] = (request[field] || 0) + value;
      }
      return { ...request };
    },
  };

  const submitQuotation = () =>
    session.withTransaction(async () => {
      const lockedRequest = await writeActiveRequestWithQuotationLock({
        model,
        filter: { _id: request._id },
        update: {},
        session,
      });
      if (!lockedRequest) return false;
      quotations.push({
        status: "pending",
        requestVersion: lockedRequest.quotationRevisionVersion,
      });
      return true;
    });

  return { request, quotations, session, model, submitQuotation };
};

test("quotation submission serializes with cancellation in either order", async () => {
  for (const firstOperation of ["quotation", "cancel"]) {
    const harness = createHarness();
    const cancelRequest = () =>
      harness.session.withTransaction(async () => {
        const request = await writeActiveRequestWithQuotationLock({
          model: harness.model,
          filter: { _id: harness.request._id, customer: "customer-1" },
          update: { $set: { status: "cancelled" } },
          session: harness.session,
        });
        if (!request) return false;
        harness.quotations.forEach((quotation) => {
          if (quotation.status === "pending") quotation.status = "cancelled";
        });
        return true;
      });
    const operations =
      firstOperation === "quotation"
        ? [harness.submitQuotation(), cancelRequest()]
        : [cancelRequest(), harness.submitQuotation()];

    await Promise.all(operations);
    assert.equal(
      harness.quotations.some((quotation) => quotation.status === "pending"),
      false
    );
    assert.equal(
      harness.request.status === "cancelled" &&
        harness.quotations.some((quotation) => quotation.status === "pending"),
      false
    );
  }
});

test("quotation submission serializes with request edits in either order", async () => {
  for (const firstOperation of ["quotation", "edit"]) {
    const harness = createHarness();
    const updateRequest = () =>
      harness.session.withTransaction(async () => {
        const request = await writeActiveRequestWithQuotationLock({
          model: harness.model,
          filter: { _id: harness.request._id, customer: "customer-1" },
          update: { $set: { title: "Updated terms" } },
          session: harness.session,
        });
        if (!request) return false;
        harness.quotations.forEach((quotation) => {
          if (quotation.status === "pending") quotation.status = "terms_updated";
        });
        return true;
      });
    const operations =
      firstOperation === "quotation"
        ? [harness.submitQuotation(), updateRequest()]
        : [updateRequest(), harness.submitQuotation()];

    await Promise.all(operations);
    assert.equal(
      harness.quotations.some(
        (quotation) =>
          quotation.status === "pending" &&
          quotation.requestVersion !== harness.request.quotationRevisionVersion
      ),
      false
    );
  }
});
