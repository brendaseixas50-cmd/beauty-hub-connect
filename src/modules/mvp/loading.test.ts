import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { agendaBounds, clientPageBounds, clientSearchFilter, rangeForView } from "./loading.ts";

describe("bounded management loading", () => {
  it("loads only the selected day, including its final second", () => {
    assert.deepEqual(agendaBounds("2026-12-22", "2026-12-22"), {
      start: "2026-12-22T00:00:00.000Z", end: "2026-12-23T00:00:00.000Z",
    });
  });
  it("preserves the Sunday to Saturday week across years", () => {
    assert.deepEqual(rangeForView("week", "2027-01-01"), { from: "2026-12-27", to: "2027-01-02" });
  });
  it("allows navigating to any historical month", () => {
    assert.deepEqual(rangeForView("month", "2024-02-20"), { from: "2024-02-01", to: "2024-02-29" });
  });
  it("loads clients in separate batches of 40 without gaps", () => {
    assert.deepEqual(clientPageBounds(0), { first: 0, last: 39 });
    assert.deepEqual(clientPageBounds(1), { first: 40, last: 79 });
    assert.deepEqual(clientPageBounds(25), { first: 1000, last: 1039 });
  });
  it("searches formatted WhatsApp numbers using normalized digits", () => {
    assert.ok(clientSearchFilter("(11) 99999-1234")?.includes("phone_normalized.ilike.%11999991234%"));
  });
  it("does not allow the search to inject additional PostgREST conditions", () => {
    assert.equal(clientSearchFilter("%_*"), null);
    assert.ok(!clientSearchFilter('Pedro),tenant_id.eq.(other')?.includes("(other"));
  });
});