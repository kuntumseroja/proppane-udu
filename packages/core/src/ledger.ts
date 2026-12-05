// Outcome ledger. Distinct from CaptureEvent (inbound WA events) in types.ts.
export type OutcomeKind =
  | "owner_confirmed_payment"
  | "lead_booked"
  | "room_unblocked"
  | "message_sent";

export interface OutcomeCapture {
  id: string;
  kind: OutcomeKind;
  amountIdr?: number;
  at: string; // ISO-8601
}

export interface LedgerStore {
  events: OutcomeCapture[];
}

export const createStore = (): LedgerStore => ({ events: [] });

export function appendCapture(store: LedgerStore, event: OutcomeCapture): void {
  store.events.push(event);
}

export function capturedSince(store: LedgerStore, since: Date) {
  const t = since.getTime();
  const out = { idr: 0, leadsBooked: 0, roomsUnblocked: 0 };
  for (const e of store.events) {
    const at = new Date(e.at).getTime();
    if (Number.isNaN(at) || at < t) continue; // invalid timestamps never count
    switch (e.kind) {
      case "owner_confirmed_payment": out.idr += e.amountIdr ?? 0; break;
      case "lead_booked": out.leadsBooked++; break;
      case "room_unblocked": out.roomsUnblocked++; break;
      default: break; // message_sent never counts
    }
  }
  return out;
}
