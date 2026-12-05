import { randomUUID } from "node:crypto";
import { createHost } from "@proppane/host/src/server.js";
import type { HostOpts, SendOutcome } from "@proppane/host/src/server.js";
import { SESSION_WINDOW_MS } from "@proppane/core/src/executor.js";
import {
  appendCapture,
  capturedSince,
  createStore as createLedger,
  type LedgerStore,
  type OutcomeKind,
} from "@proppane/core/src/ledger.js";
import { parseRosterCsv, type RosterRow } from "@proppane/core/src/roster.js";
import type { AcceptMode, Ticket } from "@proppane/core/src/types.js";

export type Host = Awaited<ReturnType<typeof createHost>>;

export interface TicketView extends Ticket {
  /** Last inbound WhatsApp message from the party (ISO), if known. */
  lastInboundAt?: string;
  /** True when the 24h WhatsApp session window has closed: free-form send is impossible. */
  sessionExpired: boolean;
  /** Draft text the approve would send, if the ticket has an auto mandate. */
  draft?: string;
}

export type ApproveOutcome =
  | { ok: true; result: "sent" }
  | { ok: false; error: string; result: SendOutcome["result"] | "unknown_ticket" | "no_mandate" };

export type ConfirmKind = Extract<OutcomeKind, "owner_confirmed_payment" | "lead_booked" | "room_unblocked">;

const WIB_OFFSET_MS = 7 * 3600 * 1000;

/** Start of the current day in WIB (UTC+7), as a Date. */
export function startOfDayWib(now: Date): Date {
  const shifted = new Date(now.getTime() + WIB_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - WIB_OFFSET_MS);
}

export class DuplicateCaptureError extends Error {
  constructor(id: string) {
    super(`Capture ${id} sudah tercatat — tidak dicatat ulang.`);
  }
}

export const ERRORS: Record<string, string> = {
  session_expired: "Sesi WhatsApp 24 jam sudah berakhir — pesan tidak dapat dikirim. Gunakan template atau hubungi manual.",
  blocked_session_expired: "Sesi WhatsApp 24 jam sudah berakhir — pesan tidak dapat dikirim.",
  blocked_kill_switch: "Kill switch aktif — pengiriman dihentikan.",
  blocked_needs_human: "Tiket memerlukan penanganan manual.",
  draft_only: "Tiket hanya draft (mode observe/off) — tidak ada pengiriman otomatis.",
  blocked_unfilled_template: "Template masih berisi placeholder ({nama}, {unit}, …) — pesan tidak dikirim.",
  blocked_send_unconfigured: "Pengiriman WhatsApp belum dikonfigurasi — pesan tidak dikirim.",
  send_failed: "Pengiriman WhatsApp gagal — tiket dikembalikan ke antrean.",
  no_mandate: "Tiket tidak punya mandat kirim.",
  unknown_ticket: "Tiket tidak ditemukan.",
};

export class PanelService {
  readonly ledger: LedgerStore = createLedger();
  private constructor(
    readonly host: Host,
    readonly roster: RosterRow[],
    private readonly now: () => Date,
  ) {}

  static async create(opts: HostOpts = {}): Promise<PanelService> {
    const now = opts.now ?? (() => new Date());
    const roster: RosterRow[] = [];
    // Host holds the roster by reference; we mutate it in place on upload.
    const host = await createHost({ ...opts, roster, now });
    return new PanelService(host, roster, now);
  }

  private async lastInbound(ticketId: string): Promise<string | undefined> {
    const caps = await this.host.store.listCaptures();
    return caps.find((c) => `tkt_${c.id}` === ticketId)?.receivedAt;
  }

  private toView(t: Ticket, lastInboundAt: string | undefined): TicketView {
    const last = lastInboundAt ? Date.parse(lastInboundAt) : NaN;
    const sessionExpired = Number.isNaN(last) || this.now().getTime() - last >= SESSION_WINDOW_MS;
    return { ...t, lastInboundAt, sessionExpired, draft: t.mandate?.snapshot.template };
  }

  async listTickets(): Promise<TicketView[]> {
    const [tickets, caps] = await Promise.all([this.host.store.listTickets(), this.host.store.listCaptures()]);
    return tickets.map((t) => this.toView(t, caps.find((c) => `tkt_${c.id}` === t.id)?.receivedAt));
  }

  async listOpenTickets(): Promise<TicketView[]> {
    return (await this.listTickets()).filter((t) => t.status === "open" || t.status === "approved");
  }

  async getTicket(id: string): Promise<TicketView | undefined> {
    return (await this.listTickets()).find((t) => t.id === id);
  }

  /** Approve-to-send. Refuses (without touching the ticket or the send port) when the session is expired. */
  async approveSend(id: string): Promise<ApproveOutcome> {
    const view = await this.getTicket(id);
    if (!view) return { ok: false, error: ERRORS.unknown_ticket, result: "unknown_ticket" };
    if (view.sessionExpired) return { ok: false, error: ERRORS.session_expired, result: "blocked_session_expired" };
    if (!view.mandate) return { ok: false, error: ERRORS.no_mandate, result: "no_mandate" };
    const { result, error } = await this.host.approveAndSend(id);
    if (result === "sent") {
      appendCapture(this.ledger, { id: `sent_${id}`, kind: "message_sent", at: this.now().toISOString() });
      return { ok: true, result };
    }
    const message = ERRORS[result] ?? result;
    return { ok: false, error: error ? `${message} (${error})` : message, result };
  }

  uploadRoster(csv: string): RosterRow[] {
    const rows = parseRosterCsv(csv); // throws on invalid; roster untouched
    this.roster.splice(0, this.roster.length, ...rows);
    return rows;
  }

  confirmCapture(kind: ConfirmKind, opts: { id?: string; amountIdr?: number } = {}) {
    if (kind === "owner_confirmed_payment" && !(Number(opts.amountIdr) > 0))
      throw new Error("amountIdr must be a positive number");
    const at = this.now().toISOString();
    // No id => server-generated unique id, so repeated confirms each count (e.g. two payments).
    // Explicit id (client retry key) that already exists is rejected loudly, never silently dropped.
    const id = opts.id ?? `${kind}_${randomUUID()}`;
    if (this.ledger.events.some((e) => e.id === id)) throw new DuplicateCaptureError(id);
    appendCapture(this.ledger, {
      id,
      kind,
      amountIdr: kind === "owner_confirmed_payment" ? Number(opts.amountIdr) : undefined,
      at,
    });
    return this.summary();
  }

  summary() {
    return capturedSince(this.ledger, startOfDayWib(this.now()));
  }

  async getModes(): Promise<{ ruleId: string; trigger: string; mode: AcceptMode }[]> {
    const p = (await this.host.store.getPolicy())!;
    return p.rules.map((r) => ({ ruleId: r.id, trigger: r.trigger, mode: r.mode }));
  }

  /** Flip a SOP between off / observe / auto by saving a new policy version. */
  async setMode(ruleId: string, mode: AcceptMode) {
    if (!["off", "observe", "auto"].includes(mode)) throw new Error("invalid mode");
    const p = (await this.host.store.getPolicy())!;
    if (!p.rules.some((r) => r.id === ruleId)) throw new Error(`unknown rule ${ruleId}`);
    await this.host.store.savePolicy({
      ...p,
      version: p.version + 1,
      rules: p.rules.map((r) => (r.id === ruleId ? { ...r, mode } : r)),
    });
    return this.getModes();
  }
}

const KEY = Symbol.for("proppane.panel.service");

// PILOT: localhost only until auth. Panel pages and /api/* routes have no authentication yet.
/** Process-wide singleton (pilot: panel and host share one in-process store). */
export function getService(): Promise<PanelService> {
  const g = globalThis as unknown as Record<symbol, Promise<PanelService> | undefined>;
  return (g[KEY] ??= PanelService.create());
}

export function setServiceForTests(s: Promise<PanelService> | undefined) {
  (globalThis as unknown as Record<symbol, unknown>)[KEY] = s;
}
