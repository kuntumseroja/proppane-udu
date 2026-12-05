import { getService, ERRORS, DuplicateCaptureError } from "./service";
import type { AcceptMode } from "@proppane/core/src/types.js";
import type { ConfirmKind } from "./service";

export interface ApiResult {
  status: number;
  body: unknown;
}

// PILOT: localhost only until auth.
/** Framework-free handlers: route files are thin adapters, tests call these directly. */
export const api = {
  async listTickets(): Promise<ApiResult> {
    const svc = await getService();
    return { status: 200, body: { tickets: await svc.listTickets() } };
  },

  async approveSend(id: string): Promise<ApiResult> {
    const svc = await getService();
    const out = await svc.approveSend(id);
    if (out.ok) return { status: 200, body: out };
    return { status: out.result === "unknown_ticket" ? 404 : 409, body: out };
  },

  async uploadRoster(csv: unknown): Promise<ApiResult> {
    if (typeof csv !== "string") return { status: 400, body: { error: "CSV text required" } };
    const svc = await getService();
    try {
      const rows = svc.uploadRoster(csv);
      return { status: 200, body: { count: rows.length } };
    } catch (e) {
      return { status: 400, body: { error: (e as Error).message } };
    }
  },

  async confirmCapture(b: { kind?: string; amountIdr?: number; id?: string } | null): Promise<ApiResult> {
    const kinds: ConfirmKind[] = ["owner_confirmed_payment", "lead_booked", "room_unblocked"];
    if (!b || !kinds.includes(b.kind as ConfirmKind)) return { status: 400, body: { error: "invalid kind" } };
    const svc = await getService();
    try {
      return { status: 200, body: svc.confirmCapture(b.kind as ConfirmKind, b) };
    } catch (e) {
      if (e instanceof DuplicateCaptureError) return { status: 409, body: { error: e.message } };
      return { status: 400, body: { error: (e as Error).message } };
    }
  },

  async summary(): Promise<ApiResult> {
    const svc = await getService();
    return { status: 200, body: svc.summary() };
  },

  async setMode(b: { ruleId?: string; mode?: string } | null): Promise<ApiResult> {
    const svc = await getService();
    try {
      return { status: 200, body: { modes: await svc.setMode(String(b?.ruleId), b?.mode as AcceptMode) } };
    } catch (e) {
      return { status: 400, body: { error: (e as Error).message } };
    }
  },
};

export { ERRORS };
