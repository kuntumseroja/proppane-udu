import { normalizePhone, lookupParty } from "@proppane/core/src/roster.js";
import type { RosterRow, PartyRef } from "@proppane/core/src/roster.js";

/** WhatsApp `from` (e.g. 62812…) → E.164 (+62812…). */
export function normalizeWaPhone(raw: string): string {
  const d = raw.replace(/[\s\-().]/g, "");
  // Bare international digits (WhatsApp omits "+"): only prepend "+",
  // never force +62. Indonesian forms (0…, 8…, 62…) and "+…" go through core.
  if (/^\d{8,15}$/.test(d) && !/^(0|8|62)/.test(d)) return `+${d}`;
  return normalizePhone(raw);
}

export function resolveParty(roster: RosterRow[], rawFrom: string): PartyRef {
  return lookupParty(roster, normalizeWaPhone(rawFrom));
}
