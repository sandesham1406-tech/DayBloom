import { NextResponse } from "next/server";
import { z } from "zod";
import { isSundayDateKey } from "@/lib/domain/sunday";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import {
  recalculateAndSaveDailyProductivity,
  syncNotificationJobsForSchedule,
} from "@/lib/server/schedules";
import { MISSED_REASON_CATEGORIES, type ActivitySchedule } from "@/types/daybloom";

const completionSchema = z.object({
  schedule_id: z.string().uuid(),
  status: z.enum(["pending", "completed", "partially_completed", "missed"]),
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
  is_undo: z.boolean().optional(),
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

  const { data: schedule, error: schedError } = await auth.supabase
    .from("activity_schedules")
    .select("*")
    .eq("id", input.schedule_id)
    .eq("user_id", auth.user.id)
    .single();

  if (schedError || !schedule) {
    return NextResponse.json({ error: "Schedule item not found" }, { status: 404 });
  }

  if (isSundayDateKey(schedule.scheduled_date)) {
    return NextResponse.json(
      { error: "Sunday is a rest day and has no tracked tasks." },
      { status: 400 }
    );
  }

  const previousStatus = schedule.status;
  const nowIso = new Date().toISOString();
  const completionPct =
    input.status === "completed"
      ? 100
      : input.status === "partially_completed"
      ? input.completion_pct ?? 50
      : 0;

  // 1. Update schedule status
  const { data: updatedSchedule, error: updateSchedErr } = await auth.supabase
    .from("activity_schedules")
    .update({ status: input.status })
    .eq("id", schedule.id)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (updateSchedErr || !updatedSchedule) {
    return NextResponse.json(
      { error: updateSchedErr?.message ?? "Failed to update schedule" },
      { status: 400 }
    );
  }

  // 2. Upsert activity_completions
  const { data: completionRow, error: compErr } = await auth.supabase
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
    .single();

  if (compErr) {
    return NextResponse.json({ error: compErr.message }, { status: 400 });
  }

  // 3. Handle missed_activity_reasons
  let missedReasonRow = null;
  if (input.status === "missed") {
    const { data: reasonData, error: reasonErr } = await auth.supabase
      .from("missed_activity_reasons")
      .upsert(
        {
          user_id: auth.user.id,
          schedule_id: schedule.id,
          completion_id: completionRow?.id ?? null,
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
  } else {
    // If status changed away from missed (e.g. undo or corrected), remove active missed record
    await auth.supabase
      .from("missed_activity_reasons")
      .delete()
      .eq("schedule_id", schedule.id)
      .eq("user_id", auth.user.id);
  }

  // 4. Append immutable audit entry to activity_history
  await auth.supabase.from("activity_history").insert({
    user_id: auth.user.id,
    schedule_id: schedule.id,
    activity_id: schedule.activity_id,
    scheduled_date: schedule.scheduled_date,
    action: input.is_undo ? "undo_status_change" : "status_updated",
    previous_status: previousStatus,
    new_status: input.status,
    previous_payload: { status: previousStatus },
    new_payload: {
      status: input.status,
      completion_pct: completionPct,
      reason_category: input.reason_category ?? null,
      written_explanation: input.written_explanation ?? null,
    },
    note: input.is_undo
      ? `Reverted status from ${previousStatus} back to ${input.status}`
      : `Updated status to ${input.status}`,
  });

  // 5. Sync notification jobs (cancels reminders if completed/missed, restores if undone to pending)
  const [{ data: profile }, { data: settings }] = await Promise.all([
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

  const timezone = profile?.timezone ?? "Asia/Kolkata";
  const clockFormat =
    (settings?.clock_format as "12h" | "24h" | undefined) ?? "12h";

  await syncNotificationJobsForSchedule(
    auth.supabase,
    auth.user.id,
    updatedSchedule as ActivitySchedule,
    timezone,
    clockFormat
  );

  // 6. Recalculate and persist daily_productivity snapshot
  const snapshot = await recalculateAndSaveDailyProductivity(
    auth.supabase,
    auth.user.id,
    schedule.scheduled_date,
    timezone
  );

  return NextResponse.json({
    schedule: updatedSchedule,
    completion: completionRow,
    missed_reason: missedReasonRow,
    daily_productivity: snapshot,
  });
}
