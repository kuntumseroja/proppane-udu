import type { Trigger } from "@proppane/core/src/types.js";
import { normalizeWaPhone } from "./identity.js";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Parse Meta Cloud API webhook body. 1:1 text only; groups dropped. */
export function parseInboundWebhook(body: unknown): Trigger[] {
  const out: Trigger[] = [];
  if (!isObj(body)) return out;
  for (const entry of arr(body.entry)) {
    if (!isObj(entry)) continue;
    for (const change of arr(entry.changes)) {
      if (!isObj(change) || !isObj(change.value)) continue;
      const value = change.value;
      const tenantId = isObj(value.metadata) ? String(value.metadata.phone_number_id ?? "") : "";
      for (const m of arr(value.messages)) {
        if (!isObj(m) || m.type !== "text" || !isObj(m.text)) continue;
        const from = String(m.from ?? "");
        if (m.group_id || (isObj(m.context) && m.context.group_id) || from.includes("@g.us")) continue;
        const id = String(m.id ?? "");
        const ts = Number(m.timestamp);
        if (!id || !Number.isFinite(ts)) continue;
        let phone: string;
        try {
          phone = normalizeWaPhone(from);
        } catch {
          continue;
        }
        out.push({
          id,
          kind: "inbound_message",
          events: [
            {
              id,
              tenantId,
              party: "lead",
              channel: "whatsapp",
              from: phone,
              text: String(m.text.body ?? ""),
              receivedAt: new Date(ts * 1000).toISOString(),
            },
          ],
        });
      }
    }
  }
  return out;
}
