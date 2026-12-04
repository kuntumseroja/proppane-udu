import { describe, it, expect } from "vitest";
import { evaluate } from "../src/eval.js";
import type { Policy, Trigger } from "../src/types.js";

const rule = { id: "rent-reminder", trigger: "rent_reminder", mode: "observe" as const };
const pol = (mode: "off" | "observe" | "auto"): Policy => ({
  version: 3,
  defaultMode: "observe",
  rules: [{ ...rule, mode }],
});
const trig = (text = "sudah transfer ya"): Trigger => ({
  id: "t1",
  kind: "rent_reminder",
  events: [
    { id: "e1", tenantId: "ten1", party: "tenant", channel: "whatsapp", from: "+62811", text, receivedAt: "2026-12-04T00:00:00Z" },
  ],
});
const stub = () => ({ confidence: 0.95 });

describe("policy eval", () => {
  it("observe mode matching rent-reminder records observe_would_accept and does not accept", () => {
    const [d] = evaluate([trig()], { policy: pol("observe"), assessFn: stub });
    expect(d.kind).toBe("observe_would_accept");
  });
  it("auto mode matching rule returns accept with Mandate.rules", () => {
    const [d] = evaluate([trig()], { policy: pol("auto"), assessFn: stub });
    expect(d.kind).toBe("accept");
    if (d.kind === "accept") {
      expect(d.mandate.ruleId).toBe("rent-reminder");
      expect(d.mandate.policyVersion).toBe(3);
      expect(d.mandate.snapshot.id).toBe("rent-reminder");
    }
  });
  it("off mode drops inferred candidates", () => {
    const [d] = evaluate([trig()], { policy: pol("off"), assessFn: stub });
    expect(d.kind).toBe("ignore");
  });
  it("discount language forces needs_human even in auto", () => {
    const [d] = evaluate([trig("minta diskon dong")], { policy: pol("auto"), assessFn: stub });
    expect(d.kind).toBe("needs_human");
    const [r] = evaluate([trig("I want a refund")], { policy: pol("auto"), assessFn: stub });
    expect(r.kind).toBe("needs_human");
  });
  it("unmatched trigger is ignored; low confidence needs human", () => {
    const [a] = evaluate([{ ...trig(), kind: "other" }], { policy: pol("auto") });
    expect(a.kind).toBe("ignore");
    const p = pol("auto");
    p.rules[0].minConfidence = 0.9;
    const [b] = evaluate([trig()], { policy: p, assessFn: () => ({ confidence: 0.5 }) });
    expect(b.kind).toBe("needs_human");
  });
  it("stem variants (discounted, refunds, diskonnya) force needs_human", () => {
    for (const txt of ["it was discounted", "any refunds?", "bisa diskonnya?", "ada potongan?"]) {
      const [d] = evaluate([trig(txt)], { policy: pol("auto"), assessFn: stub });
      expect(d.kind).toBe("needs_human");
    }
  });
  it("discount language in observe mode -> needs_human", () => {
    const [d] = evaluate([trig("minta diskon")], { policy: pol("observe"), assessFn: stub });
    expect(d.kind).toBe("needs_human");
  });
  it("discount/refund language with no matching rule or mode off -> needs_human, never ignore", () => {
    const [noRule] = evaluate([{ ...trig("Boleh minta diskon bulan ini?"), kind: "tenant_message" }], { policy: pol("auto") });
    expect(noRule).toMatchObject({ kind: "needs_human", reason: "discount/refund language" });
    expect(noRule.kind === "needs_human" && noRule.ruleId).toBeFalsy();
    const [off] = evaluate([trig("Saya mau refund deposit")], { policy: pol("off"), assessFn: stub });
    expect(off).toMatchObject({ kind: "needs_human", ruleId: "rent-reminder" });
  });
});
