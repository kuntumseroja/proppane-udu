export type AcceptMode = "off" | "observe" | "auto";

export type Party = "tenant" | "lead" | "technician";

export interface CaptureEvent {
  id: string;
  tenantId: string;
  party: Party;
  channel: "whatsapp";
  from: string;
  text: string;
  receivedAt: string; // ISO-8601
}

export interface Trigger {
  id: string;
  kind: string;
  events: CaptureEvent[];
}

export interface Rule {
  id: string;
  trigger: string;
  mode: AcceptMode;
  minConfidence?: number;
  allowlist?: string[];
  template?: string;
}

export interface Policy {
  version: number;
  defaultMode: AcceptMode;
  rules: Rule[];
}

export interface Mandate {
  policyVersion: number;
  ruleId: string;
  mode: AcceptMode;
  humanRequired: boolean;
  snapshot: Rule;
}

export type Decision =
  | { kind: "ignore"; reason: string }
  | { kind: "observe_would_accept"; ruleId: string; reason: string }
  | { kind: "accept"; ruleId: string; mandate: Mandate }
  | { kind: "needs_human"; ruleId?: string; reason: string };

export interface Ticket {
  id: string;
  tenantId: string;
  party: Party;
  status: "open" | "approved" | "denied" | "done";
  summary: string;
  mandate: Mandate | null;
  createdAt: string;
}
