import type { Decision, Mandate, Policy, Rule, Trigger } from "./types.js";

export interface Assessment {
  confidence: number;
  humanRequired?: boolean;
  reason?: string;
}
export type AssessFn = (trigger: Trigger, rule: Rule) => Assessment;

export interface EvalContext {
  policy: Policy;
  assessFn?: AssessFn;
}

const HUMAN_FORCE =
  /\b(discount\w*|refund\w*|diskon\w*|potongan\w*|keringanan|pengembalian dana)\b/i;

export const defaultAssess: AssessFn = () => ({ confidence: 1 });

export function forcesHuman(t: Trigger): boolean {
  return t.events.some((e) => HUMAN_FORCE.test(e.text));
}

export function evaluateTrigger(t: Trigger, ctx: EvalContext): Decision {
  const { policy } = ctx;
  const rule = policy.rules.find((r) => r.trigger === t.kind);
  // Discount/refund requests always reach a human, even with no matching rule or a rule set to off.
  if (forcesHuman(t))
    return { kind: "needs_human", ruleId: rule?.id, reason: "discount/refund language" };
  // No matching rule => ignore; policy.defaultMode intentionally does not apply here.
  if (!rule) return { kind: "ignore", reason: `no rule for ${t.kind}` };
  const mode = rule.mode;
  if (mode === "off") return { kind: "ignore", reason: "mode off" };

  const a = (ctx.assessFn ?? defaultAssess)(t, rule);
  if (a.humanRequired)
    return { kind: "needs_human", ruleId: rule.id, reason: a.reason ?? "assessor requires human" };
  if (rule.minConfidence !== undefined && a.confidence < rule.minConfidence)
    return { kind: "needs_human", ruleId: rule.id, reason: "confidence below minimum" };
  if (rule.allowlist && !t.events.every((e) => rule.allowlist!.includes(e.from)))
    return { kind: "needs_human", ruleId: rule.id, reason: "sender not in allowlist" };

  if (mode === "observe")
    return { kind: "observe_would_accept", ruleId: rule.id, reason: a.reason ?? "rule matched" };

  const mandate: Mandate = {
    policyVersion: policy.version,
    ruleId: rule.id,
    mode,
    humanRequired: false,
    snapshot: { ...rule },
  };
  return { kind: "accept", ruleId: rule.id, mandate };
}
