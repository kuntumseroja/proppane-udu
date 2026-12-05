import { describe, it, expect } from "vitest";
import { parseInboundWebhook } from "../src/webhook.js";

const wrap = (messages: unknown[]) => ({
  object: "whatsapp_business_account",
  entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "PN1" }, messages } }] }],
});

describe("parseInboundWebhook", () => {
  it("parses a 1:1 text message into a trigger", () => {
    const t = parseInboundWebhook(
      wrap([{ id: "wamid.1", from: "6281234567890", timestamp: "1764860000", type: "text", text: { body: "halo" } }]),
    );
    expect(t).toHaveLength(1);
    expect(t[0].id).toBe("wamid.1");
    expect(t[0].events[0]).toMatchObject({
      id: "wamid.1", tenantId: "PN1", channel: "whatsapp", from: "+6281234567890", text: "halo",
      receivedAt: new Date(1764860000 * 1000).toISOString(),
    });
  });
  it("drops group messages", () => {
    const t = parseInboundWebhook(
      wrap([
        { id: "g1", from: "6281", group_id: "120@g.us", timestamp: "1", type: "text", text: { body: "x" } },
        { id: "g2", from: "120@g.us", timestamp: "1", type: "text", text: { body: "x" } },
      ]),
    );
    expect(t).toEqual([]);
  });
  it("skips non-text and malformed input", () => {
    expect(parseInboundWebhook(null)).toEqual([]);
    expect(parseInboundWebhook({})).toEqual([]);
    expect(parseInboundWebhook(wrap([{ id: "i", from: "6281234567890", timestamp: "1", type: "image" }]))).toEqual([]);
  });
});
