import { normalizePhone, lookupParty } from "@proppane/core/src/roster.js";
import type { RosterRow, PartyRef } from "@proppane/core/src/roster.js";

/** WhatsApp `from` (e.g. 62812…) → E.164 (+62812…). */
export function normalizeWaPhone(raw: string): string {
  return normalizePhone(raw);
}

export function resolveParty(roster: RosterRow[], rawFrom: string): PartyRef {
  return lookupParty(roster, normalizeWaPhone(rawFrom));
}
