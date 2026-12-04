import type { ApiResult } from "./api";

export const json = (r: ApiResult) => Response.json(r.body, { status: r.status });
export const readJson = async (req: Request) => {
  try {
    return await req.json();
  } catch {
    return null;
  }
};
