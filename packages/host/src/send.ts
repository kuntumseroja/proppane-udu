import type { SendPort } from "@proppane/core/src/executor.js";
import { sendInSession } from "@proppane/source-whatsapp/src/send.js";

export interface SendEnv {
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_API_VERSION?: string;
}

/**
 * Cloud API in-session sender when both the token and phone-number id are set;
 * otherwise a stub the executor refuses up front (blocked_send_unconfigured).
 */
export function createSendPort(env: SendEnv): SendPort {
  const token = env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) {
    const unavailableReason = "WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID must both be set to send";
    return {
      unavailableReason,
      async send() {
        throw new Error(unavailableReason);
      },
    };
  }
  return {
    async send(to, text) {
      await sendInSession(token, to, text, { phoneNumberId, apiVersion: env.WHATSAPP_API_VERSION });
    },
  };
}
