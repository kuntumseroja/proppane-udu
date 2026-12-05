import { api } from "@/lib/api";
import { json } from "@/lib/http";
export const dynamic = "force-dynamic";
export const POST = async (req: Request) => {
  const ct = req.headers.get("content-type") ?? "";
  const csv = ct.includes("application/json") ? (await req.json().catch(() => null))?.csv : await req.text();
  return json(await api.uploadRoster(csv));
};
