"use client";

import { useEffect, useState } from "react";

const TARGET = 4_850_000;

function formatIdr(n: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export function CaptureLedger() {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setValue(TARGET);
      return;
    }
    const start = performance.now();
    const duration = 1400;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(TARGET * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <aside className="ledger" aria-label="Contoh meter tangkapan hari ini">
      <div className="ledger-label">Tertangkap hari ini · contoh</div>
      <p className="ledger-amount">{formatIdr(value)}</p>
      <ul className="ledger-rows">
        <li>
          <span>Sewa kamar 2B · dikonfirmasi</span>
          <span className="ok">+Rp2.500.000</span>
        </li>
        <li>
          <span>DP lead baru · dikonfirmasi</span>
          <span className="ok">+Rp1.500.000</span>
        </li>
        <li>
          <span>Chat “minta diskon”</span>
          <span>menunggu kamu</span>
        </li>
      </ul>
      <div className="ledger-meta">
        <span>2 lead · 1 menunggu keputusan</span>
        <span>bukan pesan terkirim</span>
      </div>
    </aside>
  );
}
