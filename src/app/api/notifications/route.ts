import { NextResponse } from "next/server";
import { z } from "zod";
import { getTodayDateKey } from "@/lib/domain/timezone";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import { syncNotificationJobsForSchedule } from "@/lib/server/schedules";
import {
  normalizeWhatsAppNumber,
  sendWhatsAppMessage,
} from "@/lib/server/whatsapp";
import { getWhatsAppEnv } from "@/lib/supabase/config";
import type { ActivitySchedule } from "@/types/daybloom";

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const [prefsRes, logsRes, inAppRes, profileRes] = await Promise.all([
    auth.supabase
      .from("notification_preferences")
      .select("*")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    auth.supabase
      .from("notification_logs")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    auth.supabase
      .from("in_app_notifications")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    auth.supabase
      .from("user_profiles")
      .select(
        "whatsapp_country_code, whatsapp_number, whatsapp_verified, whatsapp_consent_at, preferred_reminder_channel"
      )
      .eq("user_id", auth.user.id)
      .maybeSingle(),
  ]);

  const waEnv = getWhatsAppEnv();

  return NextResponse.json({
    preferences: prefsRes.data,
    logs: logsRes.data ?? [],
    inAppNotifications: inAppRes.data ?? [],
    whatsappProfile: profileRes.data,
    whatsappEnv: {
      configured: waEnv.isConfigured,
      provider: waEnv.provider,
      reminderTemplate: waEnv.reminderTemplate,
      templateLanguage: waEnv.templateLanguage,
    },
  });
}

const patchNotificationsSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_preferences"),
    whatsapp_enabled: z.boolean().optional(),
    in_app_enabled: z.boolean().optional(),
    browser_enabled: z.boolean().optional(),
    default_offsets_min: z.array(z.number().int().min(0).max(180)).optional(),
    quiet_hours_enabled: z.boolean().optional(),
    quiet_hours_start: z.string().optional(),
    quiet_hours_end: z.string().optional(),
    overdue_nudge_enabled: z.boolean().optional(),
    daily_summary_enabled: z.boolean().optional(),
    daily_summary_time: z.string().optional(),
    morning_quote_enabled: z.boolean().optional(),
    morning_quote_time: z.string().optional(),
    whatsapp_country_code: z.string().trim().min(1).max(6).optional(),
    whatsapp_number: z.string().trim().max(20).nullable().optional(),
    whatsapp_consent: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("mark_read"),
    id: z.string().uuid().optional(),
  }),
  z.object({
    action: z.literal("clear_in_app"),
  }),
  z.object({
    action: z.literal("send_test_whatsapp"),
  }),
]);

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = patchNotificationsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid notification action" },
      { status: 400 }
    );
  }

  const input = parsed.data;

  if (input.action === "mark_read") {
    const query = auth.supabase
      .from("in_app_notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("user_id", auth.user.id);
    if (input.id) {
      await query.eq("id", input.id);
    } else {
      await query.eq("is_read", false);
    }
    return NextResponse.json({ ok: true });
  }

  if (input.action === "clear_in_app") {
    await auth.supabase
      .from("in_app_notifications")
      .delete()
      .eq("user_id", auth.user.id);
    return NextResponse.json({ ok: true });
  }

  if (input.action === "send_test_whatsapp") {
    const [{ data: profile }, { data: prefs }] = await Promise.all([
      auth.supabase
        .from("user_profiles")
        .select("whatsapp_country_code, whatsapp_number, whatsapp_consent_at, full_name")
        .eq("user_id", auth.user.id)
        .single(),
      auth.supabase
        .from("notification_preferences")
        .select("whatsapp_template_name, whatsapp_template_language")
        .eq("user_id", auth.user.id)
        .maybeSingle(),
    ]);

    if (!profile?.whatsapp_number) {
      return NextResponse.json(
        { error: "Save your WhatsApp number before sending a test reminder." },
        { status: 400 }
      );
    }

    if (!profile.whatsapp_consent_at) {
      return NextResponse.json(
        { error: "WhatsApp messaging consent is required before sending messages." },
        { status: 400 }
      );
    }

    const toE164 = normalizeWhatsAppNumber(
      profile.whatsapp_country_code,
      profile.whatsapp_number
    );

    const result = await sendWhatsAppMessage({
      toE164,
      activityTitle: "DayBloom Connection Check",
      timeText: "Right now",
      fallbackBody: `Hello ${profile.full_name}! Your DayBloom WhatsApp reminders are connected and verified.`,
      templateName: prefs?.whatsapp_template_name,
      templateLanguage: prefs?.whatsapp_template_language,
    });

    await auth.supabase.from("notification_logs").insert({
      user_id: auth.user.id,
      channel: "whatsapp",
      recipient: toE164,
      template_name: prefs?.whatsapp_template_name ?? "daybloom_activity_reminder",
      status: result.ok ? "sent" : result.configured ? "failed" : "skipped",
      provider_message_id: result.providerMessageId ?? null,
      provider_response: result.providerResponse ?? null,
      error_message: result.error ?? null,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          configured: result.configured,
          error: result.error ?? "Failed to send WhatsApp test message",
        },
        { status: result.configured ? 502 : 503 }
      );
    }

    await auth.supabase
      .from("user_profiles")
      .update({ whatsapp_verified: true })
      .eq("user_id", auth.user.id);

    return NextResponse.json({
      ok: true,
      providerMessageId: result.providerMessageId,
    });
  }

  // update_preferences
  const prefUpdates: Record<string, unknown> = {};
  if (input.whatsapp_enabled !== undefined)
    prefUpdates.whatsapp_enabled = input.whatsapp_enabled;
  if (input.in_app_enabled !== undefined)
    prefUpdates.in_app_enabled = input.in_app_enabled;
  if (input.browser_enabled !== undefined)
    prefUpdates.browser_enabled = input.browser_enabled;
  if (input.default_offsets_min !== undefined)
    prefUpdates.default_offsets_min = input.default_offsets_min;
  if (input.quiet_hours_enabled !== undefined)
    prefUpdates.quiet_hours_enabled = input.quiet_hours_enabled;
  if (input.quiet_hours_start !== undefined)
    prefUpdates.quiet_hours_start = input.quiet_hours_start;
  if (input.quiet_hours_end !== undefined)
    prefUpdates.quiet_hours_end = input.quiet_hours_end;
  if (input.overdue_nudge_enabled !== undefined)
    prefUpdates.overdue_nudge_enabled = input.overdue_nudge_enabled;
  if (input.daily_summary_enabled !== undefined)
    prefUpdates.daily_summary_enabled = input.daily_summary_enabled;
  if (input.daily_summary_time !== undefined)
    prefUpdates.daily_summary_time = input.daily_summary_time;
  if (input.morning_quote_enabled !== undefined)
    prefUpdates.morning_quote_enabled = input.morning_quote_enabled;
  if (input.morning_quote_time !== undefined)
    prefUpdates.morning_quote_time = input.morning_quote_time;

  if (Object.keys(prefUpdates).length > 0) {
    await auth.supabase
      .from("notification_preferences")
      .update(prefUpdates)
      .eq("user_id", auth.user.id);
  }

  const profileUpdates: Record<string, unknown> = {};
  if (input.whatsapp_country_code !== undefined)
    profileUpdates.whatsapp_country_code = input.whatsapp_country_code;
  if (input.whatsapp_number !== undefined)
    profileUpdates.whatsapp_number = input.whatsapp_number;
  if (input.whatsapp_consent === true)
    profileUpdates.whatsapp_consent_at = new Date().toISOString();
  if (input.whatsapp_consent === false) {
    profileUpdates.whatsapp_consent_at = null;
    profileUpdates.whatsapp_verified = false;
  }

  if (Object.keys(profileUpdates).length > 0) {
    await auth.supabase
      .from("user_profiles")
      .update(profileUpdates)
      .eq("user_id", auth.user.id);
  }

  // Re-sync pending notification jobs for today & upcoming schedules with updated preferences
  const [{ data: prof }, { data: settings }] = await Promise.all([
    auth.supabase
      .from("user_profiles")
      .select("timezone")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    auth.supabase
      .from("user_settings")
      .select("clock_format")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
  ]);
  const timezone = prof?.timezone ?? "Asia/Kolkata";
  const clockFormat =
    (settings?.clock_format as "12h" | "24h" | undefined) ?? "12h";
  const today = getTodayDateKey(timezone);

  const { data: pendingScheds } = await auth.supabase
    .from("activity_schedules")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("status", "pending")
    .gte("scheduled_date", today);

  await Promise.all(
    ((pendingScheds ?? []) as ActivitySchedule[]).map((sched) =>
      syncNotificationJobsForSchedule(
        auth.supabase,
        auth.user.id,
        sched,
        timezone,
        clockFormat
      )
    )
  );

  return NextResponse.json({ ok: true });
}
