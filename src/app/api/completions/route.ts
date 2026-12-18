import { NextResponse } from "next/server";
import { z } from "zod";
import { getTaskLockStatus } from "@/lib/domain/schedule";
import { isSundayDateKey } from "@/lib/domain/sunday";
import {
  formatTimeDisplay,
  getNowMinutesInTimezone,
  getTodayDateKey,
  minutesToTimeString,
} from "@/lib/domain/timezone";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import {
  recalculateAndSaveDailyProductivity,
  syncNotificationJobsForSchedule,
} from "@/lib/server/schedules";
import { MISSED_REASON_CATEGORIES, type ActivitySchedule } from "@/types/daybloom";

const completionSchema = z.object({
  schedule_id: z.string().uuid(),
  status: z.enum(["completed", "partially_completed", "missed"]),
  completion_pct: z.number().min(0).max(100).optional(),
  completed_portion: z.string().trim().max(400).nullable().optional(),
  remaining_portion: z.string().trim().max(400).nullable().optional(),
  actual_duration_minutes: z.number().int().min(0).max(1440).nullable().optional(),
  notes: z.string().trim().max(600).nullable().optional(),
  reason_category: z
    .enum(MISSED_REASON_CATEGORIES as [string, ...string[]])
    .optional(),
  written_explanation: z.string().trim().max(1000).optional(),
  rescheduled: z.boolean().optional(),
  rescheduled_to_date: z.string().nullable().optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = completionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid completion payload" },
      { status: 400 }
    );
  }

  const input = parsed.data;

  // Enforce mandatory missed-task reason BEFORE recording missed status
  if (input.status === "missed") {
    if (!input.reason_category) {
      return NextResponse.json(
        { error: "Please select a reason category before marking an activity as missed." },
        { status: 400 }
      );
    }
    if (!input.written_explanation || input.written_explanation.trim().length < 3) {
      return NextResponse.json(
        {
          error:
            "Please add a brief explanation (at least 3 characters) before finalizing a missed activity.",
        },
        { status: 400 }
      );
    }
  }

  if (input.rescheduled_to_date && isSundayDateKey(input.rescheduled_to_date)) {
    return NextResponse.json(
      { error: "Cannot reschedule a task onto Sunday (rest day)." },
      { status: 400 }
    );
  }

  const [schedRes, profileRes, settingsRes] = await Promise.all([
    auth.supabase
      .from("activity_schedules")
      .select("*")
      .eq("id", input.schedule_id)
      .eq("user_id", auth.user.id)
      .single(),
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

  const schedule = schedRes.data as ActivitySchedule | null;
  if (schedRes.error || !schedule) {
    return NextResponse.json({ error: "Schedule item not found" }, { status: 404 });
  }

  if (isSundayDateKey(schedule.scheduled_date)) {
    return NextResponse.json(
      { error: "Sunday is a rest day and has no tracked tasks." },
      { status: 400 }
    );
  }

  // Permanent lock after confirmation
  if (schedule.status !== "pending") {
    return NextResponse.json(
      {
        error:
          "This activity is already confirmed and locked. Confirmed statuses cannot be changed.",
      },
      { status: 409 }
    );
  }

  const timezone = profileRes.data?.timezone ?? "Asia/Kolkata";
  const clockFormat =
    (settingsRes.data?.clock_format as "12h" | "24h" | undefined) ?? "12h";
  const today = getTodayDateKey(timezone);
  const nowMinutes = getNowMinutesInTimezone(timezone);

  // Time-window lock enforcement (unlocks at start_time, locks 30m after end_time)
  const lockStatus = getTaskLockStatus(schedule, today, nowMinutes);
  if (lockStatus.reason === "not_started_yet") {
    const unlockStr =
      lockStatus.unlocksAtMinutes !== null
        ? formatTimeDisplay(
            minutesToTimeString(lockStatus.unlocksAtMinutes),
            clockFormat
          )
        : "its scheduled time";
    return NextResponse.json(
      { error: `This activity is locked until ${unlockStr}.` },
      { status: 409 }
    );
  }

  if (lockStatus.shouldAutoMarkMissed) {
    return NextResponse.json(
      {
        error:
          "The 30-minute update window has closed. This activity is locked as missed.",
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const completionPct =
    input.status === "completed"
      ? 100
      : input.status === "partially_completed"
      ? input.completion_pct ?? 50
      : 0;

  // 1. Update schedule + upsert completion in parallel
  const [updateSchedRes, compRes] = await Promise.all([
    auth.supabase
      .from("activity_schedules")
      .update({ status: input.status })
      .eq("id", schedule.id)
      .eq("user_id", auth.user.id)
      .select("*")
      .single(),
    auth.supabase
      .from("activity_completions")
      .upsert(
        {
          user_id: auth.user.id,
          schedule_id: schedule.id,
          activity_id: schedule.activity_id,
          scheduled_date: schedule.scheduled_date,
          status: input.status,
          completion_pct: completionPct,
          completed_portion:
            input.status === "partially_completed"
              ? input.completed_portion ?? null
              : null,
          remaining_portion:
            input.status === "partially_completed"
              ? input.remaining_portion ?? null
              : null,
          notes: input.notes ?? null,
          actual_duration_minutes:
            input.actual_duration_minutes ??
            (input.status === "completed" ? schedule.duration_minutes : null),
          completed_at: input.status === "completed" ? nowIso : null,
        },
        { onConflict: "schedule_id" }
      )
      .select("*")
      .single(),
  ]);

  if (updateSchedRes.error || !updateSchedRes.data) {
    return NextResponse.json(
      { error: updateSchedRes.error?.message ?? "Failed to update schedule" },
      { status: 400 }
    );
  }

  if (compRes.error) {
    return NextResponse.json({ error: compRes.error.message }, { status: 400 });
  }

  // 2. Missed reason (if missed) + audit history + cancel pending reminders + productivity recalc
  let missedReasonRow = null;
  if (input.status === "missed") {
    const { data: reasonData, error: reasonErr } = await auth.supabase
      .from("missed_activity_reasons")
      .upsert(
        {
          user_id: auth.user.id,
          schedule_id: schedule.id,
          completion_id: compRes.data?.id ?? null,
          activity_id: schedule.activity_id,
          scheduled_date: schedule.scheduled_date,
          scheduled_start: schedule.start_time,
          scheduled_end: schedule.end_time,
          reason_category: input.reason_category!,
          written_explanation: input.written_explanation!.trim(),
          rescheduled: Boolean(input.rescheduled),
          rescheduled_to_date: input.rescheduled_to_date ?? null,
          recorded_at: nowIso,
        },
        { onConflict: "schedule_id" }
      )
      .select("*")
      .single();

    if (reasonErr) {
      return NextResponse.json({ error: reasonErr.message }, { status: 400 });
    }
    missedReasonRow = reasonData;
  }

  const [historyRes, snapshot] = await Promise.all([
    auth.supabase
      .from("activity_history")
      .insert({
        user_id: auth.user.id,
        schedule_id: schedule.id,
        activity_id: schedule.activity_id,
        scheduled_date: schedule.scheduled_date,
        action: "status_confirmed_locked",
        previous_status: "pending",
        new_status: input.status,
        previous_payload: { status: "pending" },
        new_payload: {
          status: input.status,
          completion_pct: completionPct,
          reason_category: input.reason_category ?? null,
          written_explanation: input.written_explanation ?? null,
        },
        note: `Confirmed & locked status as ${input.status}`,
      })
      .select("*")
      .single(),
    recalculateAndSaveDailyProductivity(
      auth.supabase,
      auth.user.id,
      schedule.scheduled_date,
      timezone
    ),
    syncNotificationJobsForSchedule(
      auth.supabase,
      auth.user.id,
      updateSchedRes.data as ActivitySchedule,
      timezone,
      clockFormat
    ),
  ]);

  return NextResponse.json({
    schedule: {
      ...(updateSchedRes.data as ActivitySchedule),
      completion: compRes.data,
      missed_reason: missedReasonRow,
    },
    completion: compRes.data,
    missed_reason: missedReasonRow,
    history_entry: historyRes.data ?? null,
    daily_productivity: snapshot,
  });
}
