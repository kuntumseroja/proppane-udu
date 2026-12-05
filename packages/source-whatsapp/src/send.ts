export interface SendOpts {
  phoneNumberId: string;
  apiVersion?: string;
}

/** Send free-form text within the 24h session window via Cloud API. */
export async function sendInSession(
  token: string,
  to: string,
  text: string,
  opts: SendOpts,
): Promise<{ id: string }> {
  const v = opts.apiVersion ?? "v21.0";
  const res = await fetch(`https://graph.facebook.com/${v}/${opts.phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: to.replace(/^\+/, ""),
      type: "text",
      text: { body: text },
    }),
  });
  if (!res.ok) throw new Error(`whatsapp send failed: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { messages?: { id: string }[] };
  return { id: data.messages?.[0]?.id ?? "" };
}
