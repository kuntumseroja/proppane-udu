import { evaluateTrigger, type EvalContext } from "./policy.js";
import type { Decision, Trigger } from "./types.js";

export type { EvalContext } from "./policy.js";

export function evaluate(batch: Trigger[], ctx: EvalContext): Decision[] {
  return batch.map((t) => evaluateTrigger(t, ctx));
}
