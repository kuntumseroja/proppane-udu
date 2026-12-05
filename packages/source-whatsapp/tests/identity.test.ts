import { describe, it, expect } from "vitest";
import { normalizeWaPhone, resolveParty } from "../src/identity.js";

describe("identity", () => {
  it("normalizes 62… to +62…", () => {
    expect(normalizeWaPhone("6281234567890")).toBe("+6281234567890");
    expect(normalizeWaPhone("+6281234567890")).toBe("+6281234567890");
  });
  it("maps local ID forms to +62", () => {
    expect(normalizeWaPhone("081234567890")).toBe("+6281234567890");
    expect(normalizeWaPhone("81234567890")).toBe("+6281234567890");
  });
  it("does not corrupt non-ID international numbers", () => {
    expect(normalizeWaPhone("14155550123")).toBe("+14155550123");
    expect(normalizeWaPhone("+14155550123")).toBe("+14155550123");
  });
  it("resolves roster tenant vs lead", () => {
    const roster = [{ phone: "+6281234567890", room: "A1", dueDate: "2026-12-05", amountIdr: 1, status: "unpaid" }];
    expect(resolveParty(roster, "6281234567890").kind).toBe("tenant");
    expect(resolveParty(roster, "6289999999999").kind).toBe("lead");
  });
});
