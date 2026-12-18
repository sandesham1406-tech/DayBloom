import { getWhatsAppEnv } from "@/lib/supabase/config";

export interface SendWhatsAppResult {
  ok: boolean;
  configured: boolean;
  provider: "meta" | "twilio";
  providerMessageId?: string;
  providerResponse?: Record<string, unknown>;
  error?: string;
}

export function normalizeWhatsAppNumber(
  countryCode: string,
  phoneNumber: string
): string {
  const cc = countryCode.replace(/[^\d]/g, "");
  const num = phoneNumber.replace(/[^\d]/g, "");
  return `+${cc}${num}`;
}

export async function sendWhatsAppMessage(params: {
  toE164: string;
  activityTitle: string;
  timeText: string;
  fallbackBody: string;
  templateName?: string;
  templateLanguage?: string;
}): Promise<SendWhatsAppResult> {
  const env = getWhatsAppEnv();

  if (!env.isConfigured) {
    return {
      ok: false,
      configured: false,
      provider: env.provider,
      error:
        "WhatsApp messaging credentials are not configured in server environment variables.",
    };
  }

  if (env.provider === "twilio") {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${env.twilioSid}/Messages.json`;
    const auth = Buffer.from(`${env.twilioSid}:${env.twilioToken}`).toString(
      "base64"
    );
    const fromVal = env.twilioFrom.startsWith("whatsapp:")
      ? env.twilioFrom
      : `whatsapp:${env.twilioFrom}`;
    const toVal = `whatsapp:${params.toE164}`;

    // Attempt 1: Free-form message (works within 24h user-initiated window)
    const freeformBody = new URLSearchParams({
      From: fromVal,
      To: toVal,
      Body: params.fallbackBody,
    });

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: freeformBody.toString(),
    });

    let json = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    // Attempt 2: If outside 24h window (Twilio error 63016) and TWILIO_CONTENT_SID is set, use template
    if (
      !response.ok &&
      env.twilioContentSid &&
      (Number(json.code) === 63016 ||
        String(json.message ?? "").toLowerCase().includes("outside the allowed window"))
    ) {
      const tplBody = new URLSearchParams({
        From: fromVal,
        To: toVal,
        ContentSid: env.twilioContentSid,
        ContentVariables: JSON.stringify({
          "1": params.activityTitle,
          "2": params.timeText,
        }),
      });
      const tplRes = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: tplBody.toString(),
      });
      json = (await tplRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (tplRes.ok) {
        return {
          ok: true,
          configured: true,
          provider: "twilio",
          providerMessageId: String(json.sid ?? ""),
          providerResponse: json,
        };
      }
      return {
        ok: false,
        configured: true,
        provider: "twilio",
        providerResponse: json,
        error: String(json.message ?? `Twilio template error ${tplRes.status}`),
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        configured: true,
        provider: "twilio",
        providerResponse: json,
        error: String(json.message ?? `Twilio error ${response.status}`),
      };
    }

    return {
      ok: true,
      configured: true,
      provider: "twilio",
      providerMessageId: String(json.sid ?? ""),
      providerResponse: json,
    };
  }

  // Official Meta WhatsApp Cloud API
  const cleanRecipient = params.toE164.replace(/[^\d]/g, "");
  const endpoint = `https://graph.facebook.com/${env.apiVersion}/${env.phoneNumberId}/messages`;
  const templateName = params.templateName || env.reminderTemplate;
  const languageCode = params.templateLanguage || env.templateLanguage;

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: cleanRecipient,
    type: "template",
    template: {
      name: templateName,
      language: { code: languageCode },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: params.activityTitle },
            { type: "text", text: params.timeText },
          ],
        },
      ],
    },
  };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const json = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;

  if (!response.ok) {
    const errObj = json.error as Record<string, unknown> | undefined;
    return {
      ok: false,
      configured: true,
      provider: "meta",
      providerResponse: json,
      error: String(
        errObj?.message ?? `Meta Cloud API error ${response.status}`
      ),
    };
  }

  const messages = (json.messages as Array<{ id?: string }> | undefined) ?? [];
  return {
    ok: true,
    configured: true,
    provider: "meta",
    providerMessageId: messages[0]?.id,
    providerResponse: json,
  };
}
