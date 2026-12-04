import type { Party } from "./types.js";

export interface RosterRow {
  phone: string; // E.164
  room: string;
  dueDate: string;
  amountIdr: number;
  status: string;
}

export type PartyRef =
  | {
      kind: Extract<Party, "tenant">;
      phone: string;
      room: string;
      dueDate: string;
      amountIdr: number;
      status: string;
    }
  | { kind: Exclude<Party, "tenant">; phone: string };

const HEADER = "phone,room,due_date,amount_idr,status";

export function normalizePhone(raw: string): string {
  const d = raw.replace(/[\s\-().]/g, "");
  if (!/^\+?\d{8,15}$/.test(d)) throw new Error(`invalid phone: "${raw}"`);
  if (d.startsWith("+")) return d;
  if (d.startsWith("62")) return `+${d}`;
  if (d.startsWith("0")) return `+62${d.slice(1)}`;
  return `+62${d}`;
}

export function parseRosterCsv(csv: string): RosterRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0 || lines[0].trim() !== HEADER) {
    throw new Error(`invalid header, expected: ${HEADER}`);
  }
  return lines.slice(1).map((line, i) => {
    const cells = line.split(",").map((c) => c.trim());
    if (cells.length !== 5) throw new Error(`row ${i + 2}: expected 5 columns`);
    const [phone, room, dueDate, amount, status] = cells;
    if (!phone) throw new Error(`row ${i + 2}: missing phone`);
    const amountIdr = Number(amount);
    if (!Number.isFinite(amountIdr)) throw new Error(`row ${i + 2}: invalid amount_idr`);
    return { phone: normalizePhone(phone), room, dueDate, amountIdr, status };
  });
}

export function lookupParty(roster: RosterRow[], phoneE164: string): PartyRef {
  let phone = phoneE164;
  try {
    phone = normalizePhone(phoneE164);
  } catch {
    /* keep raw; will resolve to lead */
  }
  const row = roster.find((r) => r.phone === phone);
  if (!row) return { kind: "lead", phone };
  return {
    kind: "tenant",
    phone: row.phone,
    room: row.room,
    dueDate: row.dueDate,
    amountIdr: row.amountIdr,
    status: row.status,
  };
}
