import { describe, it, expect } from "vitest";
import { parseRosterCsv, lookupParty } from "../src/roster.js";

const CSV = `phone,room,due_date,amount_idr,status
081234567890,A1,2026-12-05,1500000,unpaid
+6281111111111,B2,2026-12-10,2000000,paid
`;

describe("roster", () => {
  it("maps known phone to tenant with dueDate and amount", () => {
    const roster = parseRosterCsv(CSV);
    expect(roster[0].phone).toBe("+6281234567890");
    const p = lookupParty(roster, "+6281234567890");
    expect(p).toEqual({
      kind: "tenant",
      phone: "+6281234567890",
      room: "A1",
      dueDate: "2026-12-05",
      amountIdr: 1500000,
      status: "unpaid",
    });
  });

  it("unknown phone becomes lead", () => {
    const roster = parseRosterCsv(CSV);
    expect(lookupParty(roster, "+6289999999999")).toEqual({
      kind: "lead",
      phone: "+6289999999999",
    });
  });

  it("rejects group-looking rows missing phone", () => {
    const bad = `phone,room,due_date,amount_idr,status\n,A1,2026-12-05,1,unpaid\n`;
    expect(() => parseRosterCsv(bad)).toThrow(/phone/);
  });

  it("rejects duplicate phones after normalization", () => {
    const dup = `phone,room,due_date,amount_idr,status\n0812345678,A1,2026-12-05,1,unpaid\n+62812345678,B2,2026-12-05,1,unpaid\n`;
    expect(() => parseRosterCsv(dup)).toThrow(/duplicate/);
  });

  it("rejects empty amount_idr", () => {
    const bad = `phone,room,due_date,amount_idr,status\n081234567890,A1,2026-12-05,,unpaid\n`;
    expect(() => parseRosterCsv(bad)).toThrow(/amount_idr/);
  });

  it("rejects wrong header", () => {
    expect(() => parseRosterCsv("a,b\n1,2\n")).toThrow(/header/);
  });
});
