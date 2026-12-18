export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

  return {
    url,
    anonKey,
    serviceRoleKey,
    isConfigured: Boolean(
      url &&
        anonKey &&
        !url.includes("your-project-ref") &&
        !anonKey.includes("your-supabase-anon-key")
    ),
    hasServiceRole: Boolean(
      serviceRoleKey && !serviceRoleKey.includes("your-supabase-service-role-key")
    ),
  };
}

export function getWhatsAppEnv() {
  const provider = (process.env.WHATSAPP_PROVIDER?.trim() || "meta") as
    | "meta"
    | "twilio";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? "";
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() ?? "";
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim() ?? "";
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim() ?? "";
  const twilioFrom = process.env.TWILIO_WHATSAPP_FROM?.trim() ?? "";
  const twilioContentSid = process.env.TWILIO_CONTENT_SID?.trim() ?? "";

  const isMetaConfigured = Boolean(phoneNumberId && accessToken);
  const isTwilioConfigured = Boolean(twilioSid && twilioToken && twilioFrom);

  return {
    provider,
    apiVersion: process.env.WHATSAPP_CLOUD_API_VERSION?.trim() || "v21.0",
    phoneNumberId,
    accessToken,
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() ?? "",
    webhookVerifyToken:
      process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || "daybloom-verify-token",
    reminderTemplate:
      process.env.WHATSAPP_TEMPLATE_REMINDER?.trim() ||
      "daybloom_activity_reminder",
    overdueTemplate:
      process.env.WHATSAPP_TEMPLATE_OVERDUE?.trim() ||
      "daybloom_activity_checkin",
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "en",
    twilioSid,
    twilioToken,
    twilioFrom,
    twilioContentSid,
    isConfigured:
      provider === "meta" ? isMetaConfigured : isTwilioConfigured,
    isMetaConfigured,
    isTwilioConfigured,
  };
}
