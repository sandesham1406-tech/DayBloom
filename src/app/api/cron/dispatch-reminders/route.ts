import { NextResponse } from "next/server";
import { getMorningQuoteForDate } from "@/lib/domain/quotes";
import {
  formatWhatsAppReminderText,
  getNextRetryTimestamp,
  isWithinQuietHours,
} from "@/lib/domain/reminders";
import { calculateDurationMinutes } from "@/lib/domain/schedule";
import { calculateDailyProductivity, DEFAULT_PRIORITY_WEIGHTS } from "@/lib/domain/scoring";
import { addDaysToDateKey, isSundayDateKey } from "@/lib/domain/sunday";
import {
  formatTimeDisplay,
  getNowMinutesInTimezone,
  getTodayDateKey,
  timeStringToMinutes,
} from "@/lib/domain/timezone";
import {
  autoLockExpiredSchedules,
  materializeSchedulesForDates,
} from "@/lib/server/schedules";
import { normalizeWhatsAppNumber, sendWhatsAppMessage } from "@/lib/server/whatsapp";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { ActivitySchedule, PriorityWeights } from "@/types/daybloom";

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

  // Step 1: Ensure today & tomorrow schedules + reminder jobs exist and lock expired buffers
  const maintenance = await runUserMaintenanceAndNudges(admin, now);

  // Step 2: Fetch due pending jobs OR failed jobs eligible for retry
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
    const { data: claimed } = await admin
      .from("notification_jobs")
      .update({ status: "processing", attempts: (job.attempts ?? 0) + 1 })
      .eq("id", job.id)
      .in("status", ["pending", "failed"])
      .select("*")
      .maybeSingle();

    if (!claimed) continue;

    if (isSundayDateKey(claimed.scheduled_date)) {
      await admin
        .from("notification_jobs")
        .update({ status: "skipped", last_error: "Sunday rest-day suppression" })
        .eq("id", claimed.id);
      skipped += 1;
      continue;
    }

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

    if (claimed.channel === "in_app" || claimed.channel === "browser") {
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
        channel: claimed.channel,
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
    }
  }

  return NextResponse.json({
    ok: true,
    processed: (dueJobs ?? []).length,
    sent,
    skipped,
    failed,
    ...maintenance,
  });
}

async function dispatchInAppAndOptionalWhatsApp(params: {
  admin: NonNullable<ReturnType<typeof createAdminSupabaseClient>>;
  userId: string;
  dedupeKey: string;
  type: "upcoming_activity" | "activity_starting" | "missed_attention" | "daily_summary";
  title: string;
  body: string;
  templateTitle: string;
  templateTime: string;
  templateLabel: string;
  prefs: Record<string, unknown> | null;
  profile: {
    whatsapp_country_code: string | null;
    whatsapp_number: string | null;
    whatsapp_consent_at: string | null;
  };
}): Promise<boolean> {
  const {
    admin,
    userId,
    dedupeKey,
    type,
    title,
    body,
    templateTitle,
    templateTime,
    templateLabel,
    prefs,
    profile,
  } = params;

  const { data: existing } = await admin
    .from("in_app_notifications")
    .select("id")
    .eq("dedupe_key", dedupeKey)
    .maybeSingle();

  if (existing) return false;

  await admin.from("in_app_notifications").insert({
    user_id: userId,
    type,
    title,
    body,
    action_url: "/dashboard",
    dedupe_key: dedupeKey,
  });

  if (
    prefs?.whatsapp_enabled &&
    profile.whatsapp_number &&
    profile.whatsapp_consent_at
  ) {
    const toE164 = normalizeWhatsAppNumber(
      profile.whatsapp_country_code ?? "+91",
      profile.whatsapp_number
    );
    const sendRes = await sendWhatsAppMessage({
      toE164,
      activityTitle: templateTitle,
      timeText: templateTime,
      fallbackBody: body,
      templateName: String(
        prefs.whatsapp_template_name ?? "daybloom_activity_reminder"
      ),
      templateLanguage: String(prefs.whatsapp_template_language ?? "en"),
    });

    await admin.from("notification_logs").insert({
      user_id: userId,
      channel: "whatsapp",
      recipient: toE164,
      template_name: templateLabel,
      status: sendRes.ok ? "sent" : sendRes.configured ? "failed" : "skipped",
      provider_message_id: sendRes.providerMessageId ?? null,
      error_message: sendRes.error ?? null,
    });
    return sendRes.ok;
  }

  return false;
}

async function runUserMaintenanceAndNudges(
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
  let overdueNudges = 0;
  let summariesSent = 0;

  for (const profile of profiles ?? []) {
    const tz = profile.timezone || "Asia/Kolkata";
    const today = getTodayDateKey(tz, now);
    const tomorrow = addDaysToDateKey(today, 1);

    // Materialize today + tomorrow schedules/reminder jobs even if user hasn't opened browser
    await materializeSchedulesForDates(admin, profile.user_id, [today, tomorrow], tz);

    if (isSundayDateKey(today)) continue;

    // Auto-lock expired 30-min buffers
    autoLocked += await autoLockExpiredSchedules(admin, profile.user_id, tz);

    const [{ data: prefs }, { data: settings }, { data: todayScheds }] =
      await Promise.all([
        admin
          .from("notification_preferences")
          .select("*")
          .eq("user_id", profile.user_id)
          .maybeSingle(),
        admin
          .from("user_settings")
          .select("clock_format, use_priority_weights, priority_weights")
          .eq("user_id", profile.user_id)
          .maybeSingle(),
        admin
          .from("activity_schedules")
          .select("*")
          .eq("user_id", profile.user_id)
          .eq("scheduled_date", today)
          .neq("status", "cancelled"),
      ]);

    const nowMins = getNowMinutesInTimezone(tz, now);
    const clockFormat =
      (settings?.clock_format as "12h" | "24h" | undefined) ?? "12h";
    const inQuietHours = Boolean(
      prefs?.quiet_hours_enabled &&
        isWithinQuietHours(nowMins, prefs.quiet_hours_start, prefs.quiet_hours_end)
    );

    // 1. Daily sweet morning quote (Mon-Sat only)
    const quote = getMorningQuoteForDate(today);
    if (quote && prefs?.morning_quote_enabled !== false) {
      const quoteTargetMins =
        timeStringToMinutes(prefs?.morning_quote_time ?? "06:00:00") ?? 360;
      if (nowMins >= quoteTargetMins && nowMins <= quoteTargetMins + 90) {
        const sentWa = await dispatchInAppAndOptionalWhatsApp({
          admin,
          userId: profile.user_id,
          dedupeKey: `morning_quote:${profile.user_id}:${today}`,
          type: "daily_summary",
          title: "Morning Note from Dhaa 🩷",
          body: quote,
          templateTitle: `Morning Note for ${profile.full_name}`,
          templateTime: quote,
          templateLabel: "morning_sweet_quote",
          prefs,
          profile,
        });
        if (sentWa) quotesSent += 1;
      }
    }

    // 2. Overdue check-in nudges during the 30-min update window
    if (prefs?.overdue_nudge_enabled && !inQuietHours) {
      for (const sched of (todayScheds ?? []) as ActivitySchedule[]) {
        if (
          sched.status !== "pending" ||
          sched.is_excluded ||
          sched.mode !== "timetable" ||
          !sched.start_time
        ) {
          continue;
        }
        const startMin = timeStringToMinutes(sched.start_time);
        if (startMin === null) continue;
        const dur =
          sched.duration_minutes > 0
            ? sched.duration_minutes
            : calculateDurationMinutes(
                sched.start_time,
                sched.end_time,
                sched.is_milestone
              ).durationMinutes;
        const endMin = sched.is_milestone || dur === 0 ? startMin : startMin + dur;

        if (nowMins >= endMin && nowMins <= endMin + 28) {
          const msg = formatWhatsAppReminderText({
            title: sched.title_snapshot,
            startTime: sched.start_time,
            offsetMinutes: 0,
            clockFormat,
            isOverdue: true,
          });
          const sentNudge = await dispatchInAppAndOptionalWhatsApp({
            admin,
            userId: profile.user_id,
            dedupeKey: `overdue_nudge:${sched.id}`,
            type: "missed_attention",
            title: `Update ${sched.title_snapshot}`,
            body: `${msg} (Locks in ${Math.max(1, endMin + 30 - nowMins)}m)`,
            templateTitle: sched.title_snapshot,
            templateTime: formatTimeDisplay(sched.start_time, clockFormat),
            templateLabel: "overdue_nudge",
            prefs,
            profile,
          });
          if (sentNudge) overdueNudges += 1;
        }
      }
    }

    // 3. Daily progress summary
    if (prefs?.daily_summary_enabled && !inQuietHours) {
      const summaryTargetMins =
        timeStringToMinutes(prefs.daily_summary_time ?? "21:30:00") ?? 1290;
      if (nowMins >= summaryTargetMins && nowMins <= summaryTargetMins + 60) {
        const snap = calculateDailyProductivity({
          dateKey: today,
          schedules: (todayScheds ?? []) as ActivitySchedule[],
          todayDateKey: today,
          nowMinutes: nowMins,
          timezone: tz,
          usePriorityWeights: Boolean(settings?.use_priority_weights),
          priorityWeights:
            (settings?.priority_weights as PriorityWeights | undefined) ??
            DEFAULT_PRIORITY_WEIGHTS,
        });
        if (snap) {
          const summaryMsg = `Daily Summary for ${profile.full_name}: ${snap.current_pct}% score today (${snap.completed_count} done, ${snap.partial_count} partial, ${snap.missed_count} missed).`;
          const sentSummary = await dispatchInAppAndOptionalWhatsApp({
            admin,
            userId: profile.user_id,
            dedupeKey: `daily_summary_eod:${profile.user_id}:${today}`,
            type: "daily_summary",
            title: "Today's DayBloom Summary 🌸",
            body: summaryMsg,
            templateTitle: `Daily Summary (${snap.current_pct}%)`,
            templateTime: `${snap.completed_count} done / ${snap.total_eligible_count} tasks`,
            templateLabel: "daily_summary",
            prefs,
            profile,
          });
          if (sentSummary) summariesSent += 1;
        }
      }
    }
  }

  return { quotesSent, autoLocked, overdueNudges, summariesSent };
}
