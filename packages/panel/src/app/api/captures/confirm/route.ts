import { api } from "@/lib/api";
import { json, readJson } from "@/lib/http";
export const dynamic = "force-dynamic";
export const POST = async (req: Request) => json(await api.confirmCapture(await readJson(req)));
