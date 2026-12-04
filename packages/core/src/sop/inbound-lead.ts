import type { Rule } from "../types.js";

export const inboundLeadQualify: Rule = {
  id: "inbound-lead-qualify",
  trigger: "lead_inbound",
  mode: "observe",
  minConfidence: 0.8,
  template:
    "Halo {nama}, terima kasih atas minat Anda. Boleh kami tahu budget, tanggal mulai sewa, dan jumlah penghuni?",
};
