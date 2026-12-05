import type { ReactNode } from "react";
import Link from "next/link";

export const metadata = { title: "Proppane Panel" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 860, margin: "0 auto", padding: 16 }}>
        <nav style={{ display: "flex", gap: 16, marginBottom: 24 }}>
          <Link href="/">Beranda</Link>
          <Link href="/roster">Roster</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
