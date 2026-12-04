import { getService } from "@/lib/service";
export const dynamic = "force-dynamic";

// Pilot: forwards Meta webhook calls into the in-process host so tickets appear in the panel.
export const GET = async (req: Request) => {
  const svc = await getService();
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const r = await svc.host.handle("GET", "/webhook/whatsapp", { query: q });
  return new Response(r.body, { status: r.status });
};
export const POST = async (req: Request) => {
  const svc = await getService();
  const body = await req.json().catch(() => null);
  const r = await svc.host.handle("POST", "/webhook/whatsapp", { body });
  return new Response(r.body, { status: r.status });
};
