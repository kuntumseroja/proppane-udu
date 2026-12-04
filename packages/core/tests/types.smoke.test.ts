import { describe, it, expect } from "vitest";
import type { AcceptMode, Ticket } from "../src/types";

describe("core types", () => {
  it("AcceptMode includes observe as default install mode", () => {
    const modes: AcceptMode[] = ["off", "observe", "auto"];
    expect(modes).toContain("observe");
  });

  it("Ticket shape compiles", () => {
    const t: Ticket = {
      id: "t1",
      tenantId: "ten1",
      party: "lead",
      status: "open",
      summary: "x",
      mandate: null,
      createdAt: "2026-12-04T00:00:00Z",
    };
    expect(t.status).toBe("open");
  });
});
