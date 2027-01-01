import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const booking = {
  _id: "booking-1",
  status: "completed",
  startTime: "2027-01-02T08:00:00Z",
  workSubmittedAt: "2027-01-02T08:30:00Z",
  completionNotes: "Work finished",
  warrantyUntil: "2030-01-02T08:00:00Z",
  agreedPrice: 500,
  paymentStatus: "paid",
};

test("a completed customer booking keeps one visit panel and one warranty revisit across refreshes", async (t) => {
  const vite = await createServer({
    root, server: { middlewareMode: true, watch: null }, appType: "custom",
    plugins: [{
      name: "test-language",
      enforce: "pre",
      resolveId(source) { if (source.endsWith("/Language")) return "\0test-language"; },
      load(id) { if (id === "\0test-language") return "export const T = ({ children }) => children;"; },
    }],
  });
  t.after(() => vite.close());
  const { default: Visit } = await vite.ssrLoadModule("/src/pages/booking/Visit.jsx");
  const render = (value, customer = true) => renderToStaticMarkup(React.createElement(
    MemoryRouter, null, React.createElement(Visit, { booking: value, customer, now: Date.now(), refresh() {} })
  ));
  const count = (html, pattern) => [...html.matchAll(pattern)].length;

  for (const current of [booking, { ...booking }, { ...booking, revisit: { status: "requested", startTime: booking.startTime, issue: "Fix this" } }]) {
    const html = render(current);
    assert.equal(count(html, /class="visit-panel /g), 1);
    assert.equal(count(html, /class="hl-panel hl-revisit"/g), 1);
    assert.equal(count(html, /Warranty revisit/g), 1);
    assert.match(html, /visit-panel customer-kit customer-visit visit-completed/);
    assert.match(html, /Work finished/);
    assert.match(html, /Price breakdown/);
  }

  const css = await readFile(new URL("../src/components/business.css", import.meta.url), "utf8");
  const flatPanels = css.match(/\.visit-panel\.visit-completed > \.hl-panel\s*\{([^}]+)\}/)?.[1];
  assert.ok(flatPanels);
  assert.match(flatPanels, /border:0/);
  assert.match(flatPanels, /background:transparent/);
  assert.match(flatPanels, /box-shadow:none/);

  const withoutWarranty = render({ ...booking, warrantyUntil: null });
  assert.match(withoutWarranty, /visit-completed/);
  assert.doesNotMatch(withoutWarranty, /Warranty revisit/);
  const inProgress = render({ ...booking, status: "in-progress" });
  assert.doesNotMatch(inProgress, /visit-completed|Warranty revisit/);
  assert.match(render(booking, false), /visit-panel visit-completed/);
});
