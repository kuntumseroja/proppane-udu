import { describe, it, expect } from "vitest";
import { defaultSopPack } from "../src/sop/index.js";
import { evaluateTrigger } from "../src/policy.js";
import type { Policy, Trigger } from "../src/types.js";

const trig = (kind: string): Trigger => ({
  id: "t1",
  kind,
  events: [
    { id: "e1", tenantId: "x", party: "tenant", channel: "whatsapp", from: "+62811", text: "ok", receivedAt: "2026-12-04T00:00:00Z" },
  ],
});

describe("defaultSopPack", () => {
  const pack = defaultSopPack();
  it("has the three rule ids, all observe", () => {
    expect(pack.map((r) => r.id)).toEqual(["rent-reminder", "inbound-lead-qualify", "maintenance-unblock"]);
    expect(pack.every((r) => r.mode === "observe")).toBe(true);
  });
  it("has Bahasa templates", () => {
    expect(pack.every((r) => /Halo|terima kasih|Terima kasih/.test(r.template ?? ""))).toBe(true);
  });
  it("money rules require human even in auto", () => {
    const rules = pack.map((r) => ({ ...r, mode: "auto" as const }));
    const policy: Policy = { version: 1, defaultMode: "observe", rules };
    for (const k of ["tenant_rent", "maintenance_request"]) {
      expect(evaluateTrigger(trig(k), { policy }).kind).toBe("needs_human");
    }
    expect(evaluateTrigger(trig("lead_inbound"), { policy }).kind).toBe("accept");
  });
});
