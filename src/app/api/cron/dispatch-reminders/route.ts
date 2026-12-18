import { NextResponse } from "next/server";
import { getMorningQuoteForDate } from "@/lib/domain/quotes";
import { getNextRetryTimestamp, isWithinQuietHours } from "@/lib/domain/reminders";
import { isSundayDateKey } from "@/lib/domain/sunday";
import {
  formatTimeDisplay,
  getNowMinutesInTimezone,
  getTodayDateKey,
  timeStringToMinutes,
} from "@/lib/domain/timezone";
import { autoLockExpiredSchedules } from "@/lib/server/schedules";
import { normalizeWhatsAppNumber, sendWhatsAppMessage } from "@/lib/server/whatsapp";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = request.headers.get("authorization") ?? "";
  return authHeader === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  return handleDispatch(request);
}

export async function POST(request: Request) {
  return handleDispatch(request);
}

async function handleDispatch(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized cron invocation" }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role key is not configured." },
      { status: 503 }
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();

  // Fetch due pending jobs OR failed jobs eligible for retry
  const { data: dueJobs, error: jobsErr } = await admin
    .from("notification_jobs")
    .select("*")
    .or(
      `and(status.eq.pending,fire_at.lte.${nowIso}),and(status.eq.failed,next_retry_at.lte.${nowIso})`
    )
    .order("fire_at", { ascending: true })
    .limit(100);

  if (jobsErr) {
    return NextResponse.json({ error: jobsErr.message }, { status: 400 });
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const job of dueJobs ?? []) {
    // 1. Atomic claim to prevent duplicate execution across concurrent cron runs
    const { data: claimed } = await admin
      .from("notification_jobs")
      .update({ status: "processing", attempts: (job.attempts ?? 0) + 1 })
      .eq("id", job.id)
      .in("status", ["pending", "failed"])
      .select("*")
      .maybeSingle();

    if (!claimed) continue;

    // 2. Non-negotiable Sunday rest-day suppression
    if (isSundayDateKey(claimed.scheduled_date)) {
      await admin
        .from("notification_jobs")
        .update({ status: "skipped", last_error: "Sunday rest-day suppression" })
        .eq("id", claimed.id);
      skipped += 1;
      continue;
    }

    // 3. Do not remind for already completed, missed, cancelled, or excluded tasks
    if (claimed.schedule_id) {
      const { data: sched } = await admin
        .from("activity_schedules")
        .select("status, is_excluded, reminder_enabled, title_snapshot, start_time")
        .eq("id", claimed.schedule_id)
        .maybeSingle();

      if (
        !sched ||
        sched.status !== "pending" ||
        sched.is_excluded ||
        !sched.reminder_enabled
      ) {
        await admin
          .from("notification_jobs")
          .update({
            status: "cancelled",
            last_error: "Activity already addressed or cancelled",
          })
          .eq("id", claimed.id);
        skipped += 1;
        continue;
      }
    }

    const [{ data: profile }, { data: prefs }, { data: settings }] =
      await Promise.all([
        admin
          .from("user_profiles")
          .select(
            "timezone, whatsapp_country_code, whatsapp_number, whatsapp_consent_at"
          )
          .eq("user_id", claimed.user_id)
          .maybeSingle(),
        admin
          .from("notification_preferences")
          .select("*")
          .eq("user_id", claimed.user_id)
          .maybeSingle(),
        admin
          .from("user_settings")
          .select("clock_format")
          .eq("user_id", claimed.user_id)
          .maybeSingle(),
      ]);

    const timezone = profile?.timezone ?? "Asia/Kolkata";
    const clockFormat =
      (settings?.clock_format as "12h" | "24h" | undefined) ?? "12h";

    // 4. Enforce quiet hours at dispatch time too
    if (prefs?.quiet_hours_enabled) {
      const nowMins = getNowMinutesInTimezone(timezone, now);
      if (
        isWithinQuietHours(
          nowMins,
          prefs.quiet_hours_start,
          prefs.quiet_hours_end
        )
      ) {
        await admin
          .from("notification_jobs")
          .update({ status: "skipped", last_error: "Suppressed during quiet hours" })
          .eq("id", claimed.id);
        skipped += 1;
        continue;
      }
    }

    const payload = (claimed.payload ?? {}) as Record<string, unknown>;
    const title = String(payload.title ?? "Scheduled Activity");
    const message = String(payload.message ?? `Reminder: ${title}`);
    const startTime = (payload.start_time as string | null) ?? null;

    if (claimed.channel === "in_app") {
      await admin.from("in_app_notifications").upsert(
        {
          user_id: claimed.user_id,
          type:
            claimed.offset_minutes === 0
              ? "activity_starting"
              : "upcoming_activity",
          title,
          body: message,
          action_url: "/dashboard",
          dedupe_key: claimed.dedupe_key,
        },
        { onConflict: "dedupe_key", ignoreDuplicates: true }
      );

      await admin
        .from("notification_jobs")
        .update({ status: "sent" })
        .eq("id", claimed.id);

      await admin.from("notification_logs").insert({
        user_id: claimed.user_id,
        job_id: claimed.id,
        channel: "in_app",
        status: "delivered",
        delivered_at: nowIso,
      });

      sent += 1;
      continue;
    }

    if (claimed.channel === "whatsapp") {
      if (!profile?.whatsapp_number || !profile.whatsapp_consent_at || !prefs?.whatsapp_enabled) {
        await admin
          .from("notification_jobs")
          .update({
            status: "skipped",
            last_error: "WhatsApp not enabled or consent missing",
          })
          .eq("id", claimed.id);
        skipped += 1;
        continue;
      }

      const toE164 = normalizeWhatsAppNumber(
        profile.whatsapp_country_code,
        profile.whatsapp_number
      );
      const sendRes = await sendWhatsAppMessage({
        toE164,
        activityTitle: title,
        timeText: formatTimeDisplay(startTime, clockFormat),
        fallbackBody: message,
        templateName: prefs.whatsapp_template_name,
        templateLanguage: prefs.whatsapp_template_language,
      });

      if (sendRes.ok) {
        await admin
          .from("notification_jobs")
          .update({ status: "sent", last_error: null })
          .eq("id", claimed.id);

        await admin.from("notification_logs").insert({
          user_id: claimed.user_id,
          job_id: claimed.id,
          channel: "whatsapp",
          recipient: toE164,
          template_name: prefs.whatsapp_template_name,
          status: "sent",
          provider_message_id: sendRes.providerMessageId ?? null,
          provider_response: sendRes.providerResponse ?? null,
        });
        sent += 1;
      } else {
        const attempts = claimed.attempts ?? 1;
        const exhausted = attempts >= (claimed.max_attempts ?? 3) || !sendRes.configured;
        await admin
          .from("notification_jobs")
          .update({
            status: exhausted ? "skipped" : "failed",
            next_retry_at: exhausted ? null : getNextRetryTimestamp(attempts, now),
            last_error: sendRes.error ?? "WhatsApp delivery failed",
          })
          .eq("id", claimed.id);

        await admin.from("notification_logs").insert({
          user_id: claimed.user_id,
          job_id: claimed.id,
          channel: "whatsapp",
          recipient: toE164,
          template_name: prefs.whatsapp_template_name,
          status: sendRes.configured ? "failed" : "skipped",
          provider_response: sendRes.providerResponse ?? null,
          error_message: sendRes.error ?? null,
        });
        if (sendRes.configured) failed += 1;
        else skipped += 1;
      }
      continue;
    }

    // Browser notification channel logs readiness for client subscription
    await admin
      .from("notification_jobs")
      .update({ status: "sent" })
      .eq("id", claimed.id);
    sent += 1;
  }

  return NextResponse.json({
    ok: true,
    processed: (dueJobs ?? []).length,
    sent,
    skipped,
    failed,
    ...(await runMorningQuotesAndAutoLocks(admin, now)),
  });
}

async function runMorningQuotesAndAutoLocks(
  admin: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  now: Date
) {
  const { data: profiles } = await admin
    .from("user_profiles")
    .select(
      "user_id, full_name, timezone, whatsapp_country_code, whatsapp_number, whatsapp_consent_at"
    );

  let quotesSent = 0;
  let autoLocked = 0;

  for (const profile of profiles ?? []) {
    const tz = profile.timezone || "Asia/Kolkata";
    const today = getTodayDateKey(tz, now);
    if (isSundayDateKey(today)) continue;

    // 1. Auto-lock expired 30-min buffers even when user hasn't opened browser
    autoLocked += await autoLockExpiredSchedules(admin, profile.user_id, tz);

    // 2. Daily sweet morning quote (Mon-Sat only)
    const quote = getMorningQuoteForDate(today);
    if (!quote) continue;

    const { data: prefs } = await admin
      .from("notification_preferences")
      .select("*")
      .eq("user_id", profile.user_id)
      .maybeSingle();

    if (prefs?.morning_quote_enabled === false) continue;

    const nowMins = getNowMinutesInTimezone(tz, now);
    const quoteTargetMins =
      timeStringToMinutes(prefs?.morning_quote_time ?? "06:00:00") ?? 360;
    if (nowMins < quoteTargetMins || nowMins > quoteTargetMins + 90) continue;

    const dedupeKey = `morning_quote:${profile.user_id}:${today}`;
    const { data: existingQuote } = await admin
      .from("in_app_notifications")
      .select("id")
      .eq("dedupe_key", dedupeKey)
      .maybeSingle();

    if (existingQuote) continue;

    await admin.from("in_app_notifications").insert({
      user_id: profile.user_id,
      type: "daily_summary",
      title: "Morning Note from Dhaa 🩷",
      body: quote,
      action_url: "/dashboard",
      dedupe_key: dedupeKey,
    });

    if (
      prefs?.whatsapp_enabled &&
      profile.whatsapp_number &&
      profile.whatsapp_consent_at
    ) {
      const toE164 = normalizeWhatsAppNumber(
        profile.whatsapp_country_code,
        profile.whatsapp_number
      );
      const sendRes = await sendWhatsAppMessage({
        toE164,
        activityTitle: `Morning Note for ${profile.full_name}`,
        timeText: quote,
        fallbackBody: quote,
        templateName: prefs.whatsapp_template_name,
        templateLanguage: prefs.whatsapp_template_language,
      });

      await admin.from("notification_logs").insert({
        user_id: profile.user_id,
        channel: "whatsapp",
        recipient: toE164,
        template_name: "morning_sweet_quote",
        status: sendRes.ok ? "sent" : sendRes.configured ? "failed" : "skipped",
        provider_message_id: sendRes.providerMessageId ?? null,
        error_message: sendRes.error ?? null,
      });

      if (sendRes.ok) quotesSent += 1;
    }
  }

  return { quotesSent, autoLocked };
}
