import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ApproveButton } from "@/components/ApproveButton";
import { PanelService, setServiceForTests, startOfDayWib } from "@/lib/service";
import { api } from "@/lib/api";
import { createGuard } from "@/lib/guard";

const NOW = new Date("2026-12-04T15:00:00Z");
const ts = (offsetSec: number) => String(Math.floor(NOW.getTime() / 1000) + offsetSec);
const FRESH = ts(-60);
const STALE = ts(-25 * 3600);

function waBody(id: string, from: string, text: string, timestamp: string) {
  return {
    entry: [{ changes: [{ value: { metadata: { phone_number_id: "PN1" }, messages: [{ id, from, type: "text", timestamp, text: { body: text } }] } }] }],
  };
}

let send: ReturnType<typeof vi.fn>;
let svc: PanelService;

beforeEach(async () => {
  send = vi.fn().mockResolvedValue(undefined);
  svc = await PanelService.create({ env: { KILL_SWITCH: "0" }, sendPort: { send }, now: () => NOW });
  setServiceForTests(Promise.resolve(svc));
  await autoLeadFilled(svc);
});

/** Lead SOP on auto with a placeholder-free template (template fill is not built yet). */
async function autoLeadFilled(s: PanelService) {
  await s.setMode("inbound-lead-qualify", "auto");
  const p = (await s.host.store.getPolicy())!;
  await s.host.store.savePolicy({
    ...p,
    version: p.version + 1,
    rules: p.rules.map((r) => (r.id === "inbound-lead-qualify" ? { ...r, template: "Halo, terima kasih atas minat Anda." } : r)),
  });
}

const inbound = (id: string, t: string) => svc.host.handle("POST", "/webhook/whatsapp", { body: waBody(id, "6289999999999", "Halo, kamar kosong?", t) });

describe("approve-send", () => {
  it("expired session → 409 error, no send, ticket not approved", async () => {
    await inbound("w1", STALE);
    const list = (await api.listTickets()).body as { tickets: { id: string; sessionExpired: boolean }[] };
    expect(list.tickets[0].sessionExpired).toBe(true);

    const r = await api.approveSend("tkt_w1");
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain("Sesi WhatsApp");
    expect(send).not.toHaveBeenCalled();
    expect((await svc.getTicket("tkt_w1"))!.status).toBe("open");
  });

  it("fresh session → sent, ticket done, message_sent does not count as captured", async () => {
    await inbound("w2", FRESH);
    const r = await api.approveSend("tkt_w2");
    expect(r.status).toBe(200);
    expect(send).toHaveBeenCalledTimes(1);
    expect((await svc.getTicket("tkt_w2"))!.status).toBe("done");
    expect(svc.summary()).toEqual({ idr: 0, leadsBooked: 0, roomsUnblocked: 0 });
  });

  it("kill switch blocks with error", async () => {
    const ks = await PanelService.create({ env: { KILL_SWITCH: "1" }, sendPort: { send }, now: () => NOW });
    setServiceForTests(Promise.resolve(ks));
    await ks.setMode("inbound-lead-qualify", "auto");
    await ks.host.handle("POST", "/webhook/whatsapp", { body: waBody("w3", "6289999999999", "Halo", FRESH) });
    const r = await api.approveSend("tkt_w3");
    expect(r.status).toBe(409);
    expect(send).not.toHaveBeenCalled();
  });

  it("send failure → 409 with error surfaced, ticket back to open (not stuck approved)", async () => {
    send.mockRejectedValueOnce(new Error("whatsapp send failed: 500 upstream"));
    await inbound("w4", FRESH);
    const r = await api.approveSend("tkt_w4");
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ ok: false, result: "send_failed" });
    expect(JSON.stringify(r.body)).toContain("500 upstream");
    expect((await svc.getTicket("tkt_w4"))!.status).toBe("open");
  });

  it("no WhatsApp credentials → 409 blocked_send_unconfigured, no throw, ticket open", async () => {
    const bare = await PanelService.create({ env: { KILL_SWITCH: "0" }, now: () => NOW });
    setServiceForTests(Promise.resolve(bare));
    await autoLeadFilled(bare);
    await bare.host.handle("POST", "/webhook/whatsapp", { body: waBody("w5", "6289999999999", "Halo", FRESH) });
    const r = await api.approveSend("tkt_w5");
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ ok: false, result: "blocked_send_unconfigured" });
    expect(JSON.stringify(r.body)).toContain("WHATSAPP_PHONE_NUMBER_ID");
    expect((await bare.getTicket("tkt_w5"))!.status).toBe("open");
  });

  it("unknown ticket → 404", async () => {
    expect((await api.approveSend("tkt_nope")).status).toBe(404);
  });
});

describe("ApproveButton", () => {
  it("is disabled with an alert when session_expired", () => {
    const html = renderToStaticMarkup(<ApproveButton sessionExpired />);
    expect(html).toMatch(/<button[^>]*disabled/);
    expect(html).toContain("Setujui kirim");
    expect(html).toContain('data-testid="session-expired"');
  });
  it("is enabled when session is live", () => {
    const html = renderToStaticMarkup(<ApproveButton sessionExpired={false} />);
    expect(html).not.toMatch(/<button[^>]*disabled/);
  });
  it("shows error from a failed approve", () => {
    expect(renderToStaticMarkup(<ApproveButton sessionExpired={false} error="Kill switch aktif" />)).toContain("Kill switch aktif");
  });
});

describe("roster + captured today + modes", () => {
  it("uploads roster CSV; invalid CSV is 400 and keeps previous roster", async () => {
    const ok = await api.uploadRoster("phone,room,due_date,amount_idr,status\n081234567890,A1,2026-12-05,1500000,unpaid\n");
    expect(ok).toEqual({ status: 200, body: { count: 1 } });
    expect(svc.roster[0].phone).toBe("+6281234567890");
    expect((await api.uploadRoster("bad")).status).toBe(400);
    expect(svc.roster).toHaveLength(1);
  });

  it("confirm → summary: IDR, leads, rooms; rejects bad input", async () => {
    await api.confirmCapture({ kind: "owner_confirmed_payment", amountIdr: 1_500_000, id: "p1" });
    await api.confirmCapture({ kind: "lead_booked" });
    await api.confirmCapture({ kind: "room_unblocked" });
    expect((await api.summary()).body).toEqual({ idr: 1_500_000, leadsBooked: 1, roomsUnblocked: 1 });
    expect((await api.confirmCapture({ kind: "owner_confirmed_payment" })).status).toBe(400);
    expect((await api.confirmCapture({ kind: "message_sent" })).status).toBe(400);
  });

  it("second Tandai lunas is never silently dropped: no id → both count; reused id → 409", async () => {
    await api.confirmCapture({ kind: "owner_confirmed_payment", amountIdr: 1_000_000 });
    await api.confirmCapture({ kind: "owner_confirmed_payment", amountIdr: 500_000 });
    expect(svc.summary().idr).toBe(1_500_000);

    expect((await api.confirmCapture({ kind: "owner_confirmed_payment", amountIdr: 200_000, id: "dup" })).status).toBe(200);
    const dup = await api.confirmCapture({ kind: "owner_confirmed_payment", amountIdr: 200_000, id: "dup" });
    expect(dup.status).toBe(409);
    expect(JSON.stringify(dup.body)).toContain("sudah tercatat");
    expect(svc.summary().idr).toBe(1_700_000); // duplicate not double-counted
  });

  it("'today' starts at midnight WIB", () => {
    expect(startOfDayWib(NOW).toISOString()).toBe("2026-12-03T17:00:00.000Z");
  });

  it("per-SOP mode toggle persists a new policy version", async () => {
    const r = await api.setMode({ ruleId: "rent-reminder", mode: "off" });
    expect(r.status).toBe(200);
    expect((await svc.getModes()).find((m) => m.ruleId === "rent-reminder")!.mode).toBe("off");
    expect((await api.setMode({ ruleId: "nope", mode: "off" })).status).toBe(400);
    expect((await api.setMode({ ruleId: "rent-reminder", mode: "bogus" })).status).toBe(400);
  });
});

describe("in-flight guard (double-click)", () => {
  it("second call while first is in flight is ignored; allowed again after it settles", async () => {
    const g = createGuard();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const action = vi.fn(async () => {
      await gate;
      return "ok";
    });
    const first = g.run(action);
    const second = g.run(action); // same tick, e.g. double-click
    expect(g.busy).toBe(true);
    release();
    expect(await first).toBe("ok");
    expect(await second).toBeUndefined();
    expect(action).toHaveBeenCalledTimes(1);
    expect(g.busy).toBe(false);
    await g.run(action);
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("releases the guard when the action throws", async () => {
    const g = createGuard();
    await expect(g.run(async () => { throw new Error("x"); })).rejects.toThrow("x");
    expect(g.busy).toBe(false);
  });

  it("ApproveButton is disabled while pending", () => {
    expect(renderToStaticMarkup(<ApproveButton sessionExpired={false} pending />)).toMatch(/<button[^>]*disabled/);
  });
});
