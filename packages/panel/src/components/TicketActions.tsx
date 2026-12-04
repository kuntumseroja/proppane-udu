"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApproveButton } from "./ApproveButton";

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
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState<string | null>(null);

  async function approve() {
    setPending(true);
    setError(null);
    const r = await post(`/api/tickets/${encodeURIComponent(id)}/approve-send`);
    setPending(false);
    if (!r.ok) setError(r.data.error ?? "Gagal mengirim");
    router.refresh();
  }

  async function confirm(kind: "owner_confirmed_payment" | "lead_booked", label: string) {
    setNote(null);
    const r = await post("/api/captures/confirm", {
      kind,
      id: `${kind}:${id}:${crypto.randomUUID()}`, // unique per click: a 2nd payment on the same ticket is a new capture
      amountIdr: kind === "owner_confirmed_payment" ? Number(amount) : undefined,
    });
    setNote(r.ok ? `${label} tercatat` : (r.data.error ?? "Gagal mencatat"));
    router.refresh();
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
        <button type="button" onClick={() => confirm("owner_confirmed_payment", "Pembayaran")}>
          Tandai lunas
        </button>{" "}
        <button type="button" onClick={() => confirm("lead_booked", "Lead booked")}>
          Lead booked
        </button>
      </div>
      {note && <p>{note}</p>}
    </section>
  );
}
