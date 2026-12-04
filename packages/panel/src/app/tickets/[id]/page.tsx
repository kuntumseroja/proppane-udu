import Link from "next/link";
import { notFound } from "next/navigation";
import { getService } from "@/lib/service";
import { TicketActions } from "@/components/TicketActions";

export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await (await getService()).getTicket(decodeURIComponent(id));
  if (!t) notFound();
  return (
    <main>
      <p>
        <Link href="/">← Kembali</Link>
      </p>
      <h1>{t.summary}</h1>
      <p>
        Status: {t.status} · Pihak: {t.party} · Pesan terakhir: {t.lastInboundAt ?? "—"}
      </p>
      {t.draft && (
        <blockquote>
          <strong>Draf pesan:</strong> {t.draft}
        </blockquote>
      )}
      <TicketActions id={t.id} sessionExpired={t.sessionExpired} />
    </main>
  );
}
