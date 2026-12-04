import { describe, it, expect, vi } from "vitest";
import { createHost } from "../src/server.js";
import { MemoryStore, createStore, SCHEMA_SQL } from "../src/db.js";
import { assess, parseAssessment } from "../src/llm.js";

const VERIFY = "vtok";

function waBody(id: string, from: string, text: string) {
  return {
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: "PN1" },
              messages: [{ id, from, type: "text", timestamp: "1764860000", text: { body: text } }],
            },
          },
        ],
      },
    ],
  };
}

async function boot(env: Record<string, string> = {}) {
  const send = vi.fn().mockResolvedValue(undefined);
  const host = await createHost({
    env: { WHATSAPP_VERIFY_TOKEN: VERIFY, KILL_SWITCH: "0", ...env },
    sendPort: { send },
    now: () => new Date("2026-12-04T15:00:00Z"),
  });
  return { host, send };
}

describe("host loop (memory store)", () => {
  it("inbound lead in observe → observe_would_accept persisted, zero sends", async () => {
    const { host, send } = await boot();
    const res = await host.handle("POST", "/webhook/whatsapp", {
      body: waBody("wamid.1", "6289999999999", "Halo, kamar masih kosong?"),
    });
    expect(res.status).toBe(200);
    const decisions = await host.store.listDecisions();
    expect(decisions).toHaveLength(1);
    expect(decisions[0].decision.kind).toBe("observe_would_accept");
    expect(decisions[0].ruleId).toBe("inbound-lead-qualify");
    expect(send).not.toHaveBeenCalled();
    expect(await host.store.listCaptures()).toHaveLength(1);
    await host.close();
  });

  it("duplicate webhook delivery is idempotent", async () => {
    const { host } = await boot();
    const body = waBody("wamid.2", "6289999999999", "Halo");
    await host.handle("POST", "/webhook/whatsapp", { body });
    await host.handle("POST", "/webhook/whatsapp", { body });
    expect(await host.store.listDecisions()).toHaveLength(1);
    await host.close();
  });

  it("discount language → needs_human + open ticket, still zero sends", async () => {
    const { host, send } = await boot();
    await host.handle("POST", "/webhook/whatsapp", {
      body: waBody("wamid.3", "6289999999999", "Bisa diskon sewa?"),
    });
    const [d] = await host.store.listDecisions();
    expect(d.decision.kind).toBe("needs_human");
    const tickets = await host.store.listTickets();
    expect(tickets).toHaveLength(1);
    expect(tickets[0].status).toBe("open");
    expect(send).not.toHaveBeenCalled();
    await host.close();
  });

  it("GET /webhook/whatsapp verifies token", async () => {
    const { host } = await boot();
    const ok = await host.handle("GET", "/webhook/whatsapp", {
      query: { "hub.mode": "subscribe", "hub.verify_token": VERIFY, "hub.challenge": "42" },
    });
    expect(ok).toMatchObject({ status: 200, body: "42" });
    const bad = await host.handle("GET", "/webhook/whatsapp", {
      query: { "hub.mode": "subscribe", "hub.verify_token": "nope", "hub.challenge": "42" },
    });
    expect(bad.status).toBe(403);
    await host.close();
  });

  it("auto rule accepts but never sends without approved ticket (and not under kill switch)", async () => {
    const { host, send } = await boot({ KILL_SWITCH: "1" });
    const policy = (await host.store.getPolicy())!;
    await host.store.savePolicy({
      ...policy,
      version: 2,
      rules: policy.rules.map((r) => (r.trigger === "lead_inbound" ? { ...r, mode: "auto" as const } : r)),
    });
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.4", "6289999999999", "Halo") });
    const [d] = await host.store.listDecisions();
    expect(d.decision.kind).toBe("accept");
    expect(send).not.toHaveBeenCalled();
    await host.close();
  });
});

describe("llm.assess stub", () => {
  it("returns schema-validated JSON", async () => {
    const trig = { id: "t", kind: "lead_inbound", events: [] };
    const out = await assess(trig, { id: "r", trigger: "lead_inbound", mode: "observe" });
    expect(out.confidence).toBeGreaterThanOrEqual(0);
    expect(out.confidence).toBeLessThanOrEqual(1);
  });
  it("rejects malformed model output", () => {
    expect(() => parseAssessment('{"confidence": 2}')).toThrow();
    expect(() => parseAssessment("not json")).toThrow();
    expect(() => parseAssessment('{"confidence": 0.5, "extra": 1}')).toThrow();
    expect(parseAssessment('{"confidence":0.5,"humanRequired":false}').confidence).toBe(0.5);
  });
});

describe("store selection", () => {
  it("missing or 'memory' DATABASE_URL → MemoryStore; schema SQL covers all tables", () => {
    expect(createStore({})).toBeInstanceOf(MemoryStore);
    expect(createStore({ DATABASE_URL: "memory" })).toBeInstanceOf(MemoryStore);
    for (const t of ["parties", "policies", "decisions", "tickets", "captures"])
      expect(SCHEMA_SQL).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS ${t}\\b`));
  });
});
