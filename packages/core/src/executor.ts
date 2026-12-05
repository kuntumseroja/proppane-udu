import type { Ticket } from "./types.js";

export interface SendPort {
  send(to: string, text: string): Promise<void>;
  /** Set when the port cannot send (e.g. missing credentials); the executor refuses before calling send. */
  readonly unavailableReason?: string;
}

export type ExecutorResult =
  | "sent"
  | "draft_only"
  | "blocked_kill_switch"
  | "blocked_session_expired"
  | "blocked_needs_human"
  | "blocked_unfilled_template"
  | "blocked_send_unconfigured";

export interface ExecutorOpts {
  to: string;
  text: string;
  killSwitch: boolean;
  now: Date;
  /** ISO-8601 time of the last inbound message from the recipient. */
  lastInboundAt?: string;
}

export const SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;

const PLACEHOLDER = /\{[^{}]+\}/;

export async function runAssignment(
  ticket: Ticket,
  ports: SendPort,
  opts: ExecutorOpts,
): Promise<ExecutorResult> {
  if (opts.killSwitch) return "blocked_kill_switch";
  const m = ticket.mandate;
  if (!m || m.mode !== "auto") return "draft_only"; // observe/off never send
  if (m.humanRequired) return "blocked_needs_human";
  if (ticket.status !== "approved") return "blocked_needs_human";
  const last = opts.lastInboundAt ? Date.parse(opts.lastInboundAt) : NaN;
  if (Number.isNaN(last) || opts.now.getTime() - last >= SESSION_WINDOW_MS) {
    return "blocked_session_expired";
  }
  // Raw template placeholders ({nama}, {unit}, ...) must never reach a customer.
  if (!opts.text.trim() || PLACEHOLDER.test(opts.text)) return "blocked_unfilled_template";
  if (ports.unavailableReason) return "blocked_send_unconfigured";
  await ports.send(opts.to, opts.text);
  return "sent";
}
