import { describe, it, expect } from "vitest";
import { appendCapture, capturedSince, createStore } from "../src/ledger.js";

const d = (s: string) => new Date(s);
describe("capture ledger", () => {
  it("sums outcome events since date", () => {
    const s = createStore();
    appendCapture(s, { id: "1", kind: "owner_confirmed_payment", amountIdr: 1500000, at: "2026-12-03T00:00:00Z" });
    appendCapture(s, { id: "2", kind: "lead_booked", at: "2026-12-03T01:00:00Z" });
    appendCapture(s, { id: "3", kind: "room_unblocked", at: "2026-12-03T02:00:00Z" });
    appendCapture(s, { id: "4", kind: "owner_confirmed_payment", amountIdr: 500000, at: "2026-11-01T00:00:00Z" });
    expect(capturedSince(s, d("2026-12-01T00:00:00Z"))).toEqual({ idr: 1500000, leadsBooked: 1, roomsUnblocked: 1 });
  });
  it("skips events with unparseable timestamps", () => {
    const s = createStore();
    appendCapture(s, { id: "1", kind: "owner_confirmed_payment", amountIdr: 100, at: "not-a-date" });
    appendCapture(s, { id: "2", kind: "lead_booked", at: "" });
    appendCapture(s, { id: "3", kind: "room_unblocked", at: "garbage" });
    expect(capturedSince(s, d("2026-12-01T00:00:00Z"))).toEqual({ idr: 0, leadsBooked: 0, roomsUnblocked: 0 });
  });
  it("send does not bump IDR streak", () => {
    const s = createStore();
    appendCapture(s, { id: "1", kind: "message_sent", amountIdr: 999, at: "2026-12-03T00:00:00Z" });
    expect(capturedSince(s, d("2026-12-01T00:00:00Z"))).toEqual({ idr: 0, leadsBooked: 0, roomsUnblocked: 0 });
  });
});
