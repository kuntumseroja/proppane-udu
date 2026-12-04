import { api } from "@/lib/api";
import { json } from "@/lib/http";
export const dynamic = "force-dynamic";
export const POST = async (_req: Request, ctx: { params: Promise<{ id: string }> }) =>
  json(await api.approveSend((await ctx.params).id));
