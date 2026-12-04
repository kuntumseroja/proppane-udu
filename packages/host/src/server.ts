import { createServer, type Server } from "node:http";
import { evaluate } from "@proppane/core/src/eval.js";
import { runAssignment, type ExecutorResult, type SendPort } from "@proppane/core/src/executor.js";
import { defaultSopPack } from "@proppane/core/src/sop/index.js";
import type { Assessment } from "@proppane/core/src/policy.js";
import type { Decision, Policy, Ticket, Trigger } from "@proppane/core/src/types.js";
import type { RosterRow } from "@proppane/core/src/roster.js";
import { parseInboundWebhook } from "@proppane/source-whatsapp/src/webhook.js";
import { resolveParty } from "@proppane/source-whatsapp/src/identity.js";
import { createStore, type Store } from "./db.js";
import { assess } from "./llm.js";
import { createSendPort } from "./send.js";

export interface HostEnv {
  DATABASE_URL?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_API_VERSION?: string;
  WHATSAPP_VERIFY_TOKEN?: string;
  LLM_API_KEY?: string;
  KILL_SWITCH?: string;
}

export interface SendOutcome {
  result: ExecutorResult | "send_failed";
  /** Detail for send_failed / blocked_send_unconfigured. */
  error?: string;
}

export interface HostOpts {
  env?: HostEnv;
  store?: Store;
  sendPort?: SendPort;
  roster?: RosterRow[];
  now?: () => Date;
}

export interface HttpReq {
  body?: unknown;
  query?: Record<string, string>;
}
export interface HttpRes {
  status: number;
  body: string;
}

/** Map a raw inbound message onto an SOP trigger kind using the resolved party. */
function classify(t: Trigger, roster: RosterRow[]): Trigger {
  const ev = t.events[0];
  if (!ev) return t;
  const ref = resolveParty(roster, ev.from);
  const party = ref.kind;
  const text = ev.text;
  let kind: string;
  if (party === "lead") kind = "lead_inbound";
  else if (party === "technician") kind = "technician_message";
  else if (/\b(sewa|bayar|tagihan|rent|transfer)\b/i.test(text)) kind = "tenant_rent";
  else if (/\b(rusak|bocor|mati|perbaik\w*|repair)\b/i.test(text)) kind = "maintenance_request";
  else kind = "tenant_message";
  return { ...t, kind, events: t.events.map((e) => ({ ...e, party })) };
}

export async function createHost(opts: HostOpts = {}) {
  const env = opts.env ?? (process.env as HostEnv);
  const store = opts.store ?? createStore(env);
  const now = opts.now ?? (() => new Date());
  const roster = opts.roster ?? [];
  const killSwitch = env.KILL_SWITCH === "1";
  const sendPort: SendPort = opts.sendPort ?? createSendPort(env);

  await store.init();
  if (!(await store.getPolicy())) {
    const policy: Policy = { version: 1, defaultMode: "observe", rules: defaultSopPack() };
    await store.savePolicy(policy);
  }

  async function processTriggers(triggers: Trigger[]): Promise<Decision[]> {
    const policy = (await store.getPolicy())!;
    const fresh: Trigger[] = [];
    for (const t of triggers) if (!(await store.hasDecision(t.id))) fresh.push(t);
    if (fresh.length === 0) return [];

    // llm.assess is async; evaluate() takes a sync AssessFn, so pre-compute verdicts.
    const verdicts = new Map<string, Assessment>();
    for (const t of fresh) {
      const rule = policy.rules.find((r) => r.trigger === t.kind);
      if (rule) verdicts.set(t.id, await assess(t, rule, env));
    }
    const decisions = evaluate(fresh, {
      policy,
      assessFn: (t) => verdicts.get(t.id) ?? { confidence: 0 },
    });

    for (let i = 0; i < fresh.length; i++) {
      const t = fresh[i];
      const d = decisions[i];
      const ev = t.events[0];
      const tenantId = ev?.tenantId ?? "";
      for (const e of t.events) {
        await store.saveCapture(e);
        await store.upsertParty({ tenantId: e.tenantId, phone: e.from, kind: e.party });
      }
      await store.saveDecision({
        triggerId: t.id,
        tenantId,
        kind: d.kind,
        ruleId: "ruleId" in d ? d.ruleId : undefined,
        reason: "reason" in d ? d.reason : undefined,
        decision: d,
        createdAt: now().toISOString(),
      });

      if (d.kind === "accept" || d.kind === "needs_human") {
        const ticket: Ticket = {
          id: `tkt_${t.id}`,
          tenantId,
          party: ev?.party ?? "lead",
          status: "open",
          summary: `${d.kind}: ${t.kind}${ev ? ` from ${ev.from}` : ""}`,
          mandate: d.kind === "accept" ? d.mandate : null,
          createdAt: now().toISOString(),
        };
        await store.saveTicket(ticket);
        if (d.kind === "accept" && ev) {
          // Ticket is not approved yet, so the executor yields blocked_needs_human; never sends here.
          await runAssignment(ticket, sendPort, {
            to: ev.from,
            text: d.mandate.snapshot.template ?? "",
            killSwitch,
            now: now(),
            lastInboundAt: ev.receivedAt,
          });
        }
      }
      // observe_would_accept / ignore: persisted only — no send path.
    }
    return decisions;
  }

  /**
   * Approve a ticket and attempt the send via the executor (kill switch, mandate,
   * approval, 24h session, template and send-port gates all enforced there).
   * Marks the ticket done only on "sent"; any refusal or send failure restores the prior status.
   */
  async function approveAndSend(ticketId: string): Promise<SendOutcome> {
    const ticket = (await store.listTickets()).find((t) => t.id === ticketId);
    if (!ticket) throw new Error(`unknown ticket ${ticketId}`);
    const cap = (await store.listCaptures()).find((c) => `tkt_${c.id}` === ticketId);
    if (!cap) throw new Error(`no inbound capture for ${ticketId}`);
    const approved: Ticket = { ...ticket, status: "approved" };
    await store.saveTicket(approved);
    let outcome: SendOutcome;
    try {
      const result = await runAssignment(approved, sendPort, {
        to: cap.from,
        text: approved.mandate?.snapshot.template ?? "",
        killSwitch,
        now: now(),
        lastInboundAt: cap.receivedAt,
      });
      outcome =
        result === "blocked_send_unconfigured"
          ? { result, error: sendPort.unavailableReason }
          : { result };
    } catch (e) {
      outcome = { result: "send_failed", error: (e as Error).message };
    }
    await store.saveTicket(outcome.result === "sent" ? { ...approved, status: "done" } : ticket);
    return outcome;
  }

  async function handle(method: string, path: string, req: HttpReq = {}): Promise<HttpRes> {
    if (path !== "/webhook/whatsapp") return { status: 404, body: "not found" };
    if (method === "GET") {
      const q = req.query ?? {};
      const expected = env.WHATSAPP_VERIFY_TOKEN;
      if (q["hub.mode"] === "subscribe" && expected && q["hub.verify_token"] === expected)
        return { status: 200, body: q["hub.challenge"] ?? "" };
      return { status: 403, body: "forbidden" };
    }
    if (method === "POST") {
      const triggers = parseInboundWebhook(req.body).map((t) => classify(t, roster));
      await processTriggers(triggers);
      return { status: 200, body: "ok" };
    }
    return { status: 405, body: "method not allowed" };
  }

  function listen(port: number): Promise<Server> {
    const server = createServer((rq, rs) => {
      const url = new URL(rq.url ?? "/", "http://localhost");
      const chunks: Buffer[] = [];
      rq.on("data", (c) => chunks.push(c));
      rq.on("end", () => {
        let body: unknown;
        const raw = Buffer.concat(chunks).toString("utf8");
        if (raw) {
          try {
            body = JSON.parse(raw);
          } catch {
            rs.writeHead(400).end("bad json");
            return;
          }
        }
        handle(rq.method ?? "GET", url.pathname, { body, query: Object.fromEntries(url.searchParams) })
          .then((r) => rs.writeHead(r.status, { "Content-Type": "text/plain" }).end(r.body))
          .catch(() => rs.writeHead(500).end("error"));
      });
    });
    return new Promise((resolve) => server.listen(port, () => resolve(server)));
  }

  return { store, handle, processTriggers, approveAndSend, listen, close: () => store.close() };
}
