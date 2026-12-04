import { describe, it, expect, vi } from "vitest";
import { createHost } from "../src/server.js";
import { MemoryStore, createStore, SCHEMA_SQL } from "../src/db.js";
import { assess, parseAssessment } from "../src/llm.js";
import { createSendPort } from "../src/send.js";
import type { RosterRow } from "@proppane/core/src/roster.js";

const VERIFY = "vtok";

const NOW = new Date("2026-12-04T15:00:00Z");
const FRESH_TS = String(Math.floor(NOW.getTime() / 1000) - 60); // 1 min before host clock
const STALE_TS = String(Math.floor(NOW.getTime() / 1000) - 25 * 3600);

function waBody(id: string, from: string, text: string, ts = "1764860000") {
  return {
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: "PN1" },
              messages: [{ id, from, type: "text", timestamp: ts, text: { body: text } }],
            },
          },
        ],
      },
    ],
  };
}

const TENANT_ROW: RosterRow = { phone: "+6281234567890", room: "A1", dueDate: "2026-12-05", amountIdr: 1_500_000, status: "unpaid" };

async function boot(env: Record<string, string> = {}, roster: RosterRow[] = []) {
  const send = vi.fn().mockResolvedValue(undefined);
  const host = await createHost({
    env: { WHATSAPP_VERIFY_TOKEN: VERIFY, KILL_SWITCH: "0", ...env },
    sendPort: { send },
    roster,
    now: () => NOW,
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

  it("roster tenant asking diskon/refund with no rent/maintenance keyword → needs_human ticket, zero sends", async () => {
    const { host, send } = await boot({}, [TENANT_ROW]);
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.t1", "6281234567890", "Boleh minta diskon bulan ini?") });
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.t2", "6281234567890", "Saya mau refund deposit") });
    const decisions = await host.store.listDecisions();
    expect(decisions.map((d) => d.decision.kind)).toEqual(["needs_human", "needs_human"]);
    expect(decisions.every((d) => d.reason === "discount/refund language")).toBe(true);
    const tickets = await host.store.listTickets();
    expect(tickets.map((t) => [t.id, t.party, t.status])).toEqual([
      ["tkt_wamid.t1", "tenant", "open"],
      ["tkt_wamid.t2", "tenant", "open"],
    ]);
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

  const FILLED = "Halo, terima kasih atas minat Anda. Boleh kami tahu budget dan tanggal mulai sewa?";

  async function autoLead(host: Awaited<ReturnType<typeof boot>>["host"], template: string | null = FILLED) {
    const policy = (await host.store.getPolicy())!;
    await host.store.savePolicy({
      ...policy,
      version: 2,
      rules: policy.rules.map((r) =>
        r.trigger === "lead_inbound" ? { ...r, mode: "auto" as const, template: template ?? r.template } : r,
      ),
    });
  }

  it("auto accept alone never sends (ticket unapproved)", async () => {
    const { host, send } = await boot({ KILL_SWITCH: "0" });
    await autoLead(host);
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.4", "6289999999999", "Halo", FRESH_TS) });
    const [d] = await host.store.listDecisions();
    expect(d.decision.kind).toBe("accept");
    expect(send).not.toHaveBeenCalled();
    await host.close();
  });

  it("KILL_SWITCH=1 + approved ticket + fresh session → no send", async () => {
    const { host, send } = await boot({ KILL_SWITCH: "1" });
    await autoLead(host);
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.5", "6289999999999", "Halo", FRESH_TS) });
    expect(await host.approveAndSend("tkt_wamid.5")).toEqual({ result: "blocked_kill_switch" });
    expect(send).not.toHaveBeenCalled();
    expect((await host.store.listTickets())[0].status).toBe("open");
    await host.close();
  });

  it("KILL_SWITCH=0 + approved ticket + fresh session → send called", async () => {
    const { host, send } = await boot({ KILL_SWITCH: "0" });
    await autoLead(host);
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.6", "6289999999999", "Halo", FRESH_TS) });
    expect(await host.approveAndSend("tkt_wamid.6")).toEqual({ result: "sent" });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe("+6289999999999");
    expect(send.mock.calls[0][1]).toContain("terima kasih atas minat");
    expect((await host.store.listTickets())[0].status).toBe("done");
    await host.close();
  });

  it("KILL_SWITCH=0 but stale session (>24h) → no send", async () => {
    const { host, send } = await boot({ KILL_SWITCH: "0" });
    await autoLead(host);
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.7", "6289999999999", "Halo", STALE_TS) });
    expect(await host.approveAndSend("tkt_wamid.7")).toEqual({ result: "blocked_session_expired" });
    expect(send).not.toHaveBeenCalled();
    await host.close();
  });

  it("send port throws → send_failed with error surfaced, ticket back to open (not stuck approved)", async () => {
    const { host, send } = await boot({ KILL_SWITCH: "0" });
    send.mockRejectedValueOnce(new Error("whatsapp send failed: 401 bad token"));
    await autoLead(host);
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.8", "6289999999999", "Halo", FRESH_TS) });
    const out = await host.approveAndSend("tkt_wamid.8");
    expect(out).toEqual({ result: "send_failed", error: "whatsapp send failed: 401 bad token" });
    expect(send).toHaveBeenCalledTimes(1);
    expect((await host.store.listTickets())[0].status).toBe("open");
    await host.close();
  });

  it("template with unfilled {placeholders} → blocked_unfilled_template, no send", async () => {
    const { host, send } = await boot({ KILL_SWITCH: "0" });
    await autoLead(host, null); // keep default "Halo {nama}, …"
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.9", "6289999999999", "Halo", FRESH_TS) });
    expect(await host.approveAndSend("tkt_wamid.9")).toEqual({ result: "blocked_unfilled_template" });
    expect(send).not.toHaveBeenCalled();
    expect((await host.store.listTickets())[0].status).toBe("open");
    await host.close();
  });
});

describe("default send port", () => {
  it("no WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID → blocked_send_unconfigured with reason, never throws, ticket open", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const host = await createHost({ env: { KILL_SWITCH: "0", WHATSAPP_TOKEN: "tok" }, now: () => NOW });
    const policy = (await host.store.getPolicy())!;
    await host.store.savePolicy({
      ...policy,
      version: 2,
      rules: policy.rules.map((r) => (r.trigger === "lead_inbound" ? { ...r, mode: "auto" as const, template: "Halo, terima kasih." } : r)),
    });
    await host.handle("POST", "/webhook/whatsapp", { body: waBody("wamid.u1", "6289999999999", "Halo", FRESH_TS) });
    const out = await host.approveAndSend("tkt_wamid.u1");
    expect(out.result).toBe("blocked_send_unconfigured");
    expect(out.error).toMatch(/WHATSAPP_PHONE_NUMBER_ID/);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await host.store.listTickets())[0].status).toBe("open");
    await host.close();
    vi.unstubAllGlobals();
  });

  it("token + phone-number id → sends via Cloud API sendInSession", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ messages: [{ id: "wamid.out" }] }) });
    vi.stubGlobal("fetch", f);
    const port = createSendPort({ WHATSAPP_TOKEN: "TOK", WHATSAPP_PHONE_NUMBER_ID: "PN9" });
    expect(port.unavailableReason).toBeUndefined();
    await port.send("+6289999999999", "Halo");
    const [url, init] = f.mock.calls[0];
    expect(url).toContain("/PN9/messages");
    expect(init.headers.Authorization).toBe("Bearer TOK");
    expect(JSON.parse(init.body)).toMatchObject({ to: "6289999999999", text: { body: "Halo" } });
    vi.unstubAllGlobals();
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
