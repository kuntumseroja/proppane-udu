"use client";
import { useRouter } from "next/navigation";
import type { AcceptMode } from "@proppane/core/src/types.js";

const MODES: AcceptMode[] = ["off", "observe", "auto"];

export function ModeToggle({ ruleId, mode }: { ruleId: string; mode: AcceptMode }) {
  const router = useRouter();
  async function set(next: AcceptMode) {
    await fetch("/api/policy/mode", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ruleId, mode: next }),
    });
    router.refresh();
  }
  return (
    <span role="group" aria-label={`Mode ${ruleId}`}>
      {MODES.map((m) => (
        <button key={m} type="button" disabled={m === mode} aria-pressed={m === mode} onClick={() => set(m)}>
          {m}
        </button>
      ))}
    </span>
  );
}
