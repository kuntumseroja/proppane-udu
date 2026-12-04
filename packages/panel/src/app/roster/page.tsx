import { getService } from "@/lib/service";
import { RosterUpload } from "@/components/RosterUpload";

export const dynamic = "force-dynamic";

export default async function RosterPage() {
  const svc = await getService();
  return (
    <main>
      <h1>Roster penghuni</h1>
      <p>Format: phone,room,due_date,amount_idr,status</p>
      <RosterUpload initialCount={svc.roster.length} />
    </main>
  );
}
