import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateDurationMinutes } from "@/lib/domain/schedule";
import { addDaysToDateKey, filterMonToSatDates, isSundayDateKey } from "@/lib/domain/sunday";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import {
  materializeSchedulesForDates,
  recalculateAndSaveDailyProductivity,
  syncNotificationJobsForSchedule,
} from "@/lib/server/schedules";
import type { ActivitySchedule } from "@/types/daybloom";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const start = searchParams.get("start");
  const end = searchParams.get("end");

  if (!start || !end) {
    return NextResponse.json(
      { error: "start and end query parameters (YYYY-MM-DD) are required" },
      { status: 400 }
    );
  }

  const { data: profile } = await auth.supabase
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  const timezone = profile?.timezone ?? "Asia/Kolkata";

  // Materialize requested window up to 45 days safely
  const dates: string[] = [];
  let cursor = start;
  while (cursor <= end && dates.length < 45) {
    dates.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
  }
  await materializeSchedulesForDates(auth.supabase, auth.user.id, dates, timezone);

  const workingDates = filterMonToSatDates(dates);
  if (workingDates.length === 0) {
    return NextResponse.json({ schedules: [] });
  }

  const [schedRes, compRes, reasonRes] = await Promise.all([
    auth.supabase
      .from("activity_schedules")
      .select("*")
      .eq("user_id", auth.user.id)
      .gte("scheduled_date", start)
      .lte("scheduled_date", end)
      .order("scheduled_date", { ascending: true })
      .order("sort_order", { ascending: true }),
    auth.supabase
      .from("activity_completions")
      .select("*")
      .eq("user_id", auth.user.id)
      .gte("scheduled_date", start)
      .lte("scheduled_date", end),
    auth.supabase
      .from("missed_activity_reasons")
      .select("*")
      .eq("user_id", auth.user.id)
      .gte("scheduled_date", start)
      .lte("scheduled_date", end),
  ]);

  const compMap = new Map(
    (compRes.data ?? []).map((c: { schedule_id: string }) => [c.schedule_id, c])
  );
  const reasonMap = new Map(
    (reasonRes.data ?? []).map((r: { schedule_id: string }) => [r.schedule_id, r])
  );

  const enriched = (schedRes.data ?? []).map((s: ActivitySchedule) => ({
    ...s,
    completion: compMap.get(s.id) ?? null,
    missed_reason: reasonMap.get(s.id) ?? null,
  }));

  return NextResponse.json({ schedules: enriched });
}

const scheduleActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reschedule"),
    schedule_id: z.string().uuid(),
    target_date: z.string(),
    start_time: z.string().nullable().optional(),
    end_time: z.string().nullable().optional(),
  }),
  z.object({
    action: z.literal("duplicate_day"),
    source_date: z.string(),
    target_date: z.string(),
  }),
  z.object({
    action: z.literal("toggle_exclude"),
    schedule_id: z.string().uuid(),
    is_excluded: z.boolean(),
  }),
  z.object({
    action: z.literal("cancel"),
    schedule_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("split_dha_rest"),
    schedule_id: z.string().uuid(),
    split_time: z.string().default("14:00:00"),
    dha_label: z.string().trim().min(1).default("Dhaa"),
  }),
]);

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = scheduleActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid schedule action" },
      { status: 400 }
    );
  }

  const payload = parsed.data;

  if (payload.action === "reschedule" && isSundayDateKey(payload.target_date)) {
    return NextResponse.json(
      { error: "Sunday is a dedicated rest day. Please pick Monday–Saturday." },
      { status: 400 }
    );
  }
  if (
    payload.action === "duplicate_day" &&
    (isSundayDateKey(payload.target_date) || isSundayDateKey(payload.source_date))
  ) {
    return NextResponse.json(
      { error: "Sunday cannot be used as source or target for routine duplication." },
      { status: 400 }
    );
  }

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

  if (payload.action === "reschedule") {

    const { data: existing } = await auth.supabase
      .from("activity_schedules")
      .select("*")
      .eq("id", payload.schedule_id)
      .eq("user_id", auth.user.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Schedule item not found" }, { status: 404 });
    }

    const nextStart =
      payload.start_time !== undefined ? payload.start_time : existing.start_time;
    const nextEnd =
      payload.end_time !== undefined ? payload.end_time : existing.end_time;
    const { durationMinutes, crossesMidnight } =
      existing.mode === "timetable"
        ? calculateDurationMinutes(nextStart, nextEnd, existing.is_milestone)
        : { durationMinutes: existing.duration_minutes, crossesMidnight: false };

    const { data: updated, error } = await auth.supabase
      .from("activity_schedules")
      .update({
        scheduled_date: payload.target_date,
        start_time: nextStart,
        end_time: nextEnd,
        duration_minutes: durationMinutes,
        crosses_midnight: crossesMidnight,
        status: "pending",
      })
      .eq("id", existing.id)
      .eq("user_id", auth.user.id)
      .select("*")
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to reschedule" },
        { status: 400 }
      );
    }

    await auth.supabase.from("activity_history").insert({
      user_id: auth.user.id,
      schedule_id: existing.id,
      activity_id: existing.activity_id,
      scheduled_date: payload.target_date,
      action: "rescheduled",
      previous_status: existing.status,
      new_status: "pending",
      previous_payload: {
        scheduled_date: existing.scheduled_date,
        start_time: existing.start_time,
        end_time: existing.end_time,
      },
      new_payload: {
        scheduled_date: payload.target_date,
        start_time: nextStart,
        end_time: nextEnd,
      },
      note: `Rescheduled from ${existing.scheduled_date} to ${payload.target_date}`,
    });

    await syncNotificationJobsForSchedule(
      auth.supabase,
      auth.user.id,
      updated as ActivitySchedule,
      timezone,
      clockFormat
    );

    await recalculateAndSaveDailyProductivity(
      auth.supabase,
      auth.user.id,
      existing.scheduled_date,
      timezone
    );
    await recalculateAndSaveDailyProductivity(
      auth.supabase,
      auth.user.id,
      payload.target_date,
      timezone
    );

    return NextResponse.json({ schedule: updated });
  }

  if (payload.action === "duplicate_day") {

    const { data: sourceItems } = await auth.supabase
      .from("activity_schedules")
      .select("*")
      .eq("user_id", auth.user.id)
      .eq("scheduled_date", payload.source_date)
      .neq("status", "cancelled")
      .order("sort_order", { ascending: true });

    if (!sourceItems || sourceItems.length === 0) {
      return NextResponse.json(
        { error: "No scheduled items found on source date." },
        { status: 404 }
      );
    }

    const clones = sourceItems.map((s: ActivitySchedule) => ({
      user_id: auth.user.id,
      activity_id: s.activity_id,
      category_id: s.category_id,
      scheduled_date: payload.target_date,
      title_snapshot: s.title_snapshot,
      description_snapshot: s.description_snapshot,
      category_name_snapshot: s.category_name_snapshot,
      category_color_snapshot: s.category_color_snapshot,
      category_icon_snapshot: s.category_icon_snapshot,
      mode: s.mode,
      start_time: s.start_time,
      end_time: s.end_time,
      is_milestone: s.is_milestone,
      crosses_midnight: s.crosses_midnight,
      duration_minutes: s.duration_minutes,
      priority: s.priority,
      is_mandatory: s.is_mandatory,
      is_excluded: false,
      reminder_enabled: s.reminder_enabled,
      reminder_offsets_min: s.reminder_offsets_min,
      notes: s.notes,
      status: "pending",
      sort_order: s.sort_order,
    }));

    const { data: inserted, error } = await auth.supabase
      .from("activity_schedules")
      .insert(clones)
      .select("*");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    for (const sched of (inserted ?? []) as ActivitySchedule[]) {
      await syncNotificationJobsForSchedule(
        auth.supabase,
        auth.user.id,
        sched,
        timezone,
        clockFormat
      );
    }

    return NextResponse.json({ insertedCount: inserted?.length ?? 0 });
  }

  if (payload.action === "toggle_exclude" || payload.action === "cancel") {
    const { data: existing } = await auth.supabase
      .from("activity_schedules")
      .select("*")
      .eq("id", payload.schedule_id)
      .eq("user_id", auth.user.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Schedule item not found" }, { status: 404 });
    }

    const patch =
      payload.action === "cancel"
        ? { status: "cancelled" }
        : { is_excluded: payload.is_excluded };

    const { data: updated, error } = await auth.supabase
      .from("activity_schedules")
      .update(patch)
      .eq("id", existing.id)
      .eq("user_id", auth.user.id)
      .select("*")
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to update schedule" },
        { status: 400 }
      );
    }

    await syncNotificationJobsForSchedule(
      auth.supabase,
      auth.user.id,
      updated as ActivitySchedule,
      timezone,
      clockFormat
    );

    await recalculateAndSaveDailyProductivity(
      auth.supabase,
      auth.user.id,
      existing.scheduled_date,
      timezone
    );

    return NextResponse.json({ schedule: updated });
  }

  // split_dha_rest: divides combined 1 PM - 3 PM block into two blocks cleanly
  const { data: combined } = await auth.supabase
    .from("activity_schedules")
    .select("*")
    .eq("id", payload.schedule_id)
    .eq("user_id", auth.user.id)
    .single();

  if (!combined || !combined.start_time || !combined.end_time) {
    return NextResponse.json(
      { error: "Combined schedule block not found" },
      { status: 404 }
    );
  }

  const firstDur = calculateDurationMinutes(combined.start_time, payload.split_time);
  const secondDur = calculateDurationMinutes(payload.split_time, combined.end_time);
  if (firstDur.durationMinutes <= 0 || secondDur.durationMinutes <= 0) {
    return NextResponse.json(
      { error: "Split time must lie strictly between start and end time." },
      { status: 400 }
    );
  }

  const { data: updatedFirst } = await auth.supabase
    .from("activity_schedules")
    .update({
      title_snapshot: payload.dha_label,
      end_time: payload.split_time,
      duration_minutes: firstDur.durationMinutes,
    })
    .eq("id", combined.id)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  const { data: createdSecond } = await auth.supabase
    .from("activity_schedules")
    .insert({
      user_id: auth.user.id,
      activity_id: combined.activity_id,
      category_id: combined.category_id,
      scheduled_date: combined.scheduled_date,
      title_snapshot: "Rest & Recharge",
      description_snapshot: "Split rest block",
      category_name_snapshot: "Rest",
      category_color_snapshot: "#E7DDF9",
      category_icon_snapshot: "Moon",
      mode: "timetable",
      start_time: payload.split_time,
      end_time: combined.end_time,
      is_milestone: false,
      crosses_midnight: secondDur.crossesMidnight,
      duration_minutes: secondDur.durationMinutes,
      priority: combined.priority,
      is_mandatory: false,
      is_excluded: false,
      reminder_enabled: combined.reminder_enabled,
      reminder_offsets_min: combined.reminder_offsets_min,
      status: "pending",
      sort_order: combined.sort_order + 1,
    })
    .select("*")
    .single();

  return NextResponse.json({ first: updatedFirst, second: createdSecond });
}
