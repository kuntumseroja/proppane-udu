import type { Rule } from "../types.js";

// Money-touching: empty allowlist => evaluator always returns needs_human (humanRequired).
export const rentReminder: Rule = {
  id: "rent-reminder",
  trigger: "tenant_rent",
  mode: "observe",
  minConfidence: 0.9,
  allowlist: [],
  template:
    "Halo {nama}, ini pengingat sewa unit {unit} sebesar {jumlah} jatuh tempo pada {tanggal}. Mohon konfirmasi pembayaran. Terima kasih.",
};
