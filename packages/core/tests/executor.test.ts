import { describe, it, expect, vi } from "vitest";
import { runAssignment } from "../src/executor.js";
import type { Mandate, Ticket } from "../src/types.js";

const mandate = (o: Partial<Mandate> = {}): Mandate => ({
  policyVersion: 1,
  ruleId: "r",
  mode: "auto",
  humanRequired: false,
  snapshot: { id: "r", trigger: "t", mode: "auto" },
  ...o,
});
const ticket = (m: Mandate | null = mandate()): Ticket => ({
  id: "t1", tenantId: "x", party: "tenant", status: "approved",
  summary: "s", mandate: m, createdAt: "2026-12-04T00:00:00Z",
});
const now = new Date("2026-12-04T12:00:00Z");
const base = { to: "6281", text: "hi", now, lastInboundAt: "2026-12-04T06:00:00Z", killSwitch: false };
const port = () => ({ send: vi.fn().mockResolvedValue(undefined) });

describe("runAssignment", () => {
  it("unfilled {placeholder} or empty text is blocked before SendPort is called", async () => {
    const p = port();
    expect(await runAssignment(ticket(), p, { ...base, text: "Halo {nama}" })).toBe("blocked_unfilled_template");
    expect(await runAssignment(ticket(), p, { ...base, text: "  " })).toBe("blocked_unfilled_template");
    expect(p.send).not.toHaveBeenCalled();
  });
  it("port with unavailableReason is blocked_send_unconfigured, send never called", async () => {
    const p = { ...port(), unavailableReason: "no creds" };
    expect(await runAssignment(ticket(), p, base)).toBe("blocked_send_unconfigured");
    expect(p.send).not.toHaveBeenCalled();
  });
  it("kill-switch blocks send before SendPort is called", async () => {
    const p = port();
    expect(await runAssignment(ticket(mandate({ humanRequired: true })), p, { ...base, killSwitch: true })).toBe("blocked_kill_switch");
    expect(p.send).not.toHaveBeenCalled();
  });
  it("observe Mandate never calls SendPort (draft_only)", async () => {
    const p = port();
    expect(await runAssignment(ticket(mandate({ mode: "observe" })), p, base)).toBe("draft_only");
    expect(p.send).not.toHaveBeenCalled();
  });
  it("null/off mandate is draft_only", async () => {
    const p = port();
    expect(await runAssignment(ticket(null), p, base)).toBe("draft_only");
    expect(await runAssignment(ticket(mandate({ mode: "off" })), p, base)).toBe("draft_only");
    expect(p.send).not.toHaveBeenCalled();
  });
  it("humanRequired mandate is blocked_needs_human", async () => {
    const p = port();
    expect(await runAssignment(ticket(mandate({ humanRequired: true })), p, base)).toBe("blocked_needs_human");
    expect(p.send).not.toHaveBeenCalled();
  });
  it("auto mandate with non-approved ticket never sends", async () => {
    const p = port();
    for (const status of ["open", "denied", "done"] as const) {
      expect(await runAssignment({ ...ticket(), status }, p, base)).toBe("blocked_needs_human");
    }
    expect(p.send).not.toHaveBeenCalled();
  });
  it("session_expired when outside 24h window", async () => {
    const p = port();
    expect(await runAssignment(ticket(), p, { ...base, lastInboundAt: "2026-12-03T11:59:00Z" })).toBe("blocked_session_expired");
    expect(await runAssignment(ticket(), p, { ...base, lastInboundAt: undefined })).toBe("blocked_session_expired");
    expect(p.send).not.toHaveBeenCalled();
  });
  it("approve-to-send in window calls SendPort once", async () => {
    const p = port();
    expect(await runAssignment(ticket(), p, base)).toBe("sent");
    expect(p.send).toHaveBeenCalledTimes(1);
    expect(p.send).toHaveBeenCalledWith("6281", "hi");
  });
});
