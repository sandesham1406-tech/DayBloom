import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateDurationMinutes } from "@/lib/domain/schedule";
import {
  addDaysToDateKey,
  filterMonToSatWeekdays,
  getIsoWeekday,
  isSundayDateKey,
} from "@/lib/domain/sunday";
import { getTodayDateKey } from "@/lib/domain/timezone";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import {
  materializeSchedulesForDates,
  syncNotificationJobsForSchedule,
} from "@/lib/server/schedules";
import type { ActivitySchedule } from "@/types/daybloom";

const patchActivitySchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  start_time: z.string().nullable().optional(),
  end_time: z.string().nullable().optional(),
  is_milestone: z.boolean().optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
  repeat_days: z.array(z.number().int().min(1).max(6)).optional(),
  due_date: z.string().nullable().optional(),
  estimated_minutes: z.number().int().min(0).max(1440).nullable().optional(),
  is_mandatory: z.boolean().optional(),
  allow_overlap: z.boolean().optional(),
  reminder_enabled: z.boolean().optional(),
  reminder_offsets_min: z.array(z.number().int().min(0).max(180)).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  sort_order: z.number().int().min(0).optional(),
  syncPendingFutureSchedules: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchActivitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("activities")
    .select("*")
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Activity not found" }, { status: 404 });
  }

  const input = parsed.data;
  if (input.due_date && isSundayDateKey(input.due_date)) {
    return NextResponse.json(
      { error: "Sunday is a rest day and cannot have scheduled tasks." },
      { status: 400 }
    );
  }

  const nextStart =
    input.start_time !== undefined ? input.start_time : existing.start_time;
  const nextEnd =
    input.end_time !== undefined ? input.end_time : existing.end_time;
  const nextMilestone =
    input.is_milestone !== undefined ? input.is_milestone : existing.is_milestone;

  const { durationMinutes, crossesMidnight } =
    existing.mode === "timetable"
      ? calculateDurationMinutes(nextStart, nextEnd, nextMilestone)
      : {
          durationMinutes:
            input.estimated_minutes ?? existing.estimated_minutes ?? 30,
          crossesMidnight: false,
        };

  const updateFields: Record<string, unknown> = {
    version: (existing.version ?? 1) + 1,
    duration_minutes: durationMinutes,
    crosses_midnight: crossesMidnight,
  };

  if (input.title !== undefined) updateFields.title = input.title;
  if (input.description !== undefined) updateFields.description = input.description;
  if (input.category_id !== undefined) updateFields.category_id = input.category_id;
  if (input.start_time !== undefined) updateFields.start_time = input.start_time;
  if (input.end_time !== undefined) updateFields.end_time = input.end_time;
  if (input.is_milestone !== undefined) updateFields.is_milestone = input.is_milestone;
  if (input.priority !== undefined) updateFields.priority = input.priority;
  if (input.repeat_days !== undefined) {
    updateFields.repeat_days = filterMonToSatWeekdays(input.repeat_days);
  }
  if (input.due_date !== undefined) updateFields.due_date = input.due_date;
  if (input.estimated_minutes !== undefined)
    updateFields.estimated_minutes = input.estimated_minutes;
  if (input.is_mandatory !== undefined) updateFields.is_mandatory = input.is_mandatory;
  if (input.allow_overlap !== undefined) updateFields.allow_overlap = input.allow_overlap;
  if (input.reminder_enabled !== undefined)
    updateFields.reminder_enabled = input.reminder_enabled;
  if (input.reminder_offsets_min !== undefined)
    updateFields.reminder_offsets_min = input.reminder_offsets_min;
  if (input.notes !== undefined) updateFields.notes = input.notes;
  if (input.sort_order !== undefined) updateFields.sort_order = input.sort_order;

  const { data: updated, error: updateError } = await auth.supabase
    .from("activities")
    .update(updateFields)
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  // Update ONLY pending today/future schedules — NEVER touch past or already-completed historical rows!
  if (input.syncPendingFutureSchedules !== false) {
    const { data: profile } = await auth.supabase
      .from("user_profiles")
      .select("timezone")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    const { data: settings } = await auth.supabase
      .from("user_settings")
      .select("clock_format")
      .eq("user_id", auth.user.id)
      .maybeSingle();

    const tz = profile?.timezone ?? "Asia/Kolkata";
    const clockFormat =
      (settings?.clock_format as "12h" | "24h" | undefined) ?? "12h";
    const today = getTodayDateKey(tz);

    let categorySnapshot: Record<string, string> = {};
    if (updated.category_id) {
      const { data: cat } = await auth.supabase
        .from("categories")
        .select("name, color, icon")
        .eq("id", updated.category_id)
        .maybeSingle();
      if (cat) {
        categorySnapshot = {
          category_name_snapshot: cat.name,
          category_color_snapshot: cat.color,
          category_icon_snapshot: cat.icon,
        };
      }
    }

    const { data: updatedSchedules } = await auth.supabase
      .from("activity_schedules")
      .update({
        title_snapshot: updated.title,
        description_snapshot: updated.description,
        category_id: updated.category_id,
        ...categorySnapshot,
        start_time: updated.start_time,
        end_time: updated.end_time,
        is_milestone: updated.is_milestone,
        crosses_midnight: updated.crosses_midnight,
        duration_minutes: updated.duration_minutes,
        priority: updated.priority,
        is_mandatory: updated.is_mandatory,
        reminder_enabled: updated.reminder_enabled,
        reminder_offsets_min: updated.reminder_offsets_min,
        notes: updated.notes,
        sort_order: updated.sort_order,
      })
      .eq("user_id", auth.user.id)
      .eq("activity_id", id)
      .eq("status", "pending")
      .gte("scheduled_date", today)
      .select("*");

    for (const sched of (updatedSchedules ?? []) as ActivitySchedule[]) {
      await syncNotificationJobsForSchedule(
        auth.supabase,
        auth.user.id,
        sched,
        tz,
        clockFormat
      );
    }

    // If repeat_days changed, remove pending schedules on dropped weekdays and materialize newly added weekdays
    if (input.repeat_days !== undefined) {
      const allowedWeekdays = new Set(updated.repeat_days as number[]);
      const droppedIds = ((updatedSchedules ?? []) as ActivitySchedule[])
        .filter((s) => !allowedWeekdays.has(getIsoWeekday(s.scheduled_date)))
        .map((s) => s.id);

      if (droppedIds.length > 0) {
        await auth.supabase
          .from("notification_jobs")
          .update({ status: "cancelled" })
          .eq("user_id", auth.user.id)
          .in("schedule_id", droppedIds)
          .eq("status", "pending");

        await auth.supabase
          .from("activity_schedules")
          .delete()
          .eq("user_id", auth.user.id)
          .in("id", droppedIds);
      }

      const next7Days = Array.from({ length: 7 }, (_, i) =>
        addDaysToDateKey(today, i)
      );
      await materializeSchedulesForDates(
        auth.supabase,
        auth.user.id,
        next7Days,
        tz
      );
    }
  }

  return NextResponse.json({ activity: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const { id } = await context.params;

  // Archive activity instead of wiping historical records
  const { error: archiveError } = await auth.supabase
    .from("activities")
    .update({ is_archived: true })
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (archiveError) {
    return NextResponse.json({ error: archiveError.message }, { status: 400 });
  }

  const { data: profile } = await auth.supabase
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  const today = getTodayDateKey(profile?.timezone ?? "Asia/Kolkata");

  // Cancel future pending schedules and their pending reminder jobs, leaving past history intact!
  const { data: futurePending } = await auth.supabase
    .from("activity_schedules")
    .select("id")
    .eq("user_id", auth.user.id)
    .eq("activity_id", id)
    .eq("status", "pending")
    .gte("scheduled_date", today);

  const ids = (futurePending ?? []).map((r: { id: string }) => r.id);
  if (ids.length > 0) {
    await auth.supabase
      .from("notification_jobs")
      .update({ status: "cancelled" })
      .eq("user_id", auth.user.id)
      .in("schedule_id", ids)
      .eq("status", "pending");

    await auth.supabase
      .from("activity_schedules")
      .delete()
      .eq("user_id", auth.user.id)
      .in("id", ids);
  }

  return NextResponse.json({ ok: true });
}
