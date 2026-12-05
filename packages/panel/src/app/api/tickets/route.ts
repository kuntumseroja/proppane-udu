import { api } from "@/lib/api";
import { json } from "@/lib/http";
export const dynamic = "force-dynamic";
export const GET = async () => json(await api.listTickets());
