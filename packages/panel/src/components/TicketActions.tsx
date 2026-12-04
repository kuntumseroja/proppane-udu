"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApproveButton } from "./ApproveButton";
import { createGuard } from "@/lib/guard";

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export function TicketActions({ id, sessionExpired }: { id: string; sessionExpired: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const guard = useRef(createGuard()).current; // one in-flight action at a time (approve OR confirm)
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState<string | null>(null);

  function approve() {
    return guard.run(async () => {
      setPending(true);
      setError(null);
      try {
        const r = await post(`/api/tickets/${encodeURIComponent(id)}/approve-send`);
        if (!r.ok) setError(r.data.error ?? "Gagal mengirim");
      } finally {
        setPending(false);
      }
      router.refresh();
    });
  }

  function confirm(kind: "owner_confirmed_payment" | "lead_booked", label: string) {
    return guard.run(async () => {
      setPending(true);
      setNote(null);
      // Capture id generated once, at action start (not per render/retry of the handler).
      const captureId = `${kind}:${id}:${crypto.randomUUID()}`;
      try {
        const r = await post("/api/captures/confirm", {
          kind,
          id: captureId,
          amountIdr: kind === "owner_confirmed_payment" ? Number(amount) : undefined,
        });
        setNote(r.ok ? `${label} tercatat` : (r.data.error ?? "Gagal mencatat"));
      } finally {
        setPending(false);
      }
      router.refresh();
    });
  }

  return (
    <section>
      <ApproveButton sessionExpired={sessionExpired} pending={pending} error={error} onApprove={approve} />
      <div style={{ marginTop: 16 }}>
        <input
          inputMode="numeric"
          placeholder="Jumlah (IDR)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />{" "}
        <button type="button" disabled={pending} onClick={() => confirm("owner_confirmed_payment", "Pembayaran")}>
          Tandai lunas
        </button>{" "}
        <button type="button" disabled={pending} onClick={() => confirm("lead_booked", "Lead booked")}>
          Lead booked
        </button>
      </div>
      {note && <p>{note}</p>}
    </section>
  );
}
