import Link from "next/link";
import { getService } from "@/lib/service";
import { ModeToggle } from "@/components/ModeToggle";

export const dynamic = "force-dynamic";

const idr = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);

export default async function Home() {
  const svc = await getService();
  const [tickets, modes] = [await svc.listOpenTickets(), await svc.getModes()];
  const s = svc.summary();
  return (
    <main>
      <h1>Tertangkap hari ini</h1>
      <p data-testid="captured-today">
        {idr(s.idr)} · {s.leadsBooked} lead booked · {s.roomsUnblocked} kamar dibuka
      </p>

      <h2>Antrian tiket</h2>
      {tickets.length === 0 ? (
        <p>Tidak ada tiket terbuka.</p>
      ) : (
        <ul>
          {tickets.map((t) => (
            <li key={t.id}>
              <Link href={`/tickets/${encodeURIComponent(t.id)}`}>{t.summary}</Link> — {t.status}
              {t.sessionExpired && " (sesi berakhir)"}
            </li>
          ))}
        </ul>
      )}

      <h2>SOP</h2>
      <ul>
        {modes.map((m) => (
          <li key={m.ruleId}>
            {m.ruleId} ({m.trigger}): <ModeToggle ruleId={m.ruleId} mode={m.mode} />
          </li>
        ))}
      </ul>
    </main>
  );
}
