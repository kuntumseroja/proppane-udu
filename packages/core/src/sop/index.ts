import type { Rule } from "../types.js";
import { rentReminder } from "./rent-reminder.js";
import { inboundLeadQualify } from "./inbound-lead.js";
import { maintenanceUnblock } from "./maintenance.js";

export function defaultSopPack(): Rule[] {
  return [rentReminder, inboundLeadQualify, maintenanceUnblock].map((r) => ({
    ...r,
    allowlist: r.allowlist ? [...r.allowlist] : undefined,
  }));
}
