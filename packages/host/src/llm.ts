import type { Assessment } from "@proppane/core/src/policy.js";
import type { Rule, Trigger } from "@proppane/core/src/types.js";

const ALLOWED = new Set(["confidence", "humanRequired", "reason"]);

/** Strict schema: {confidence: 0..1, humanRequired?: boolean, reason?: string}; no extra keys. */
export function parseAssessment(raw: string): Assessment {
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    throw new Error("llm.assess: output is not valid JSON");
  }
  if (typeof v !== "object" || v === null || Array.isArray(v))
    throw new Error("llm.assess: output must be a JSON object");
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!ALLOWED.has(k)) throw new Error(`llm.assess: unexpected key "${k}"`);
  if (typeof o.confidence !== "number" || !Number.isFinite(o.confidence) || o.confidence < 0 || o.confidence > 1)
    throw new Error("llm.assess: confidence must be a number in [0,1]");
  if (o.humanRequired !== undefined && typeof o.humanRequired !== "boolean")
    throw new Error("llm.assess: humanRequired must be boolean");
  if (o.reason !== undefined && typeof o.reason !== "string") throw new Error("llm.assess: reason must be string");
  return o as unknown as Assessment;
}

/**
 * Stub assessor. No network call: returns a fixed, schema-validated JSON verdict.
 * A real provider (LLM_API_KEY) replaces `completeJson` and must pass the same parseAssessment.
 */
export async function assess(_trigger: Trigger, _rule: Rule, _env: { LLM_API_KEY?: string } = {}): Promise<Assessment> {
  const raw = JSON.stringify({ confidence: 0.9, humanRequired: false, reason: "stub assessor" });
  return parseAssessment(raw);
}
