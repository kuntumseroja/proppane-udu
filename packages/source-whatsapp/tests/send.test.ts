import { describe, it, expect, vi } from "vitest";
import { sendInSession } from "../src/send.js";

describe("sendInSession", () => {
  it("posts text to Cloud API", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ messages: [{ id: "wamid.9" }] }) });
    vi.stubGlobal("fetch", f);
    const r = await sendInSession("TOK", "+6281234567890", "hi", { phoneNumberId: "PN1" });
    expect(r.id).toBe("wamid.9");
    const [url, init] = f.mock.calls[0];
    expect(url).toContain("/PN1/messages");
    expect(init.headers.Authorization).toBe("Bearer TOK");
    expect(JSON.parse(init.body)).toMatchObject({ messaging_product: "whatsapp", to: "6281234567890", type: "text", text: { body: "hi" } });
  });
  it("throws on HTTP error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400, text: async () => "bad" }));
    await expect(sendInSession("T", "+62811111111", "x", { phoneNumberId: "P" })).rejects.toThrow(/400/);
  });
});
