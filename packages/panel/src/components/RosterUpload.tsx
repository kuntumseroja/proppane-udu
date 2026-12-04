"use client";
import { useState } from "react";

export function RosterUpload({ initialCount }: { initialCount: number }) {
  const [csv, setCsv] = useState("phone,room,due_date,amount_idr,status\n");
  const [msg, setMsg] = useState<string | null>(null);
  const [count, setCount] = useState(initialCount);

  async function upload() {
    const res = await fetch("/api/roster/csv", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ csv }),
    });
    const data = await res.json();
    if (res.ok) {
      setCount(data.count);
      setMsg(`${data.count} penghuni dimuat`);
    } else setMsg(data.error);
  }

  return (
    <section>
      <p>Penghuni terdaftar: {count}</p>
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setCsv(await f.text());
        }}
      />
      <textarea rows={10} cols={70} value={csv} onChange={(e) => setCsv(e.target.value)} />
      <div>
        <button type="button" onClick={upload}>
          Unggah roster
        </button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
