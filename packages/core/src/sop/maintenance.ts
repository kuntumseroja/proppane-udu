import type { Rule } from "../types.js";

// Money-touching (repair cost): empty allowlist => always needs_human.
export const maintenanceUnblock: Rule = {
  id: "maintenance-unblock",
  trigger: "maintenance_request",
  mode: "observe",
  minConfidence: 0.85,
  allowlist: [],
  template:
    "Halo {teknisi}, mohon jadwalkan perbaikan {masalah} di unit {unit}. Konfirmasi estimasi biaya dan waktu sebelum mulai.",
};
