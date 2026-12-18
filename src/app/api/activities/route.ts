import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateDurationMinutes, detectScheduleOverlaps } from "@/lib/domain/schedule";
import { addDaysToDateKey, filterMonToSatWeekdays, isSundayDateKey } from "@/lib/domain/sunday";
import { getTodayDateKey } from "@/lib/domain/timezone";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import { materializeSchedulesForDates } from "@/lib/server/schedules";
import type { Activity } from "@/types/daybloom";

const createActivitySchema = z.object({
  title: z.string().trim().min(1, "Activity name is required").max(120),
  description: z.string().trim().max(500).nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  routine_id: z.string().uuid().nullable().optional(),
  mode: z.enum(["timetable", "todo"]).default("timetable"),
  start_time: z.string().nullable().optional(),
  end_time: z.string().nullable().optional(),
  is_milestone: z.boolean().default(false),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  repeat_days: z.array(z.number().int().min(1).max(6)).default([1, 2, 3, 4, 5, 6]),
  repeat_frequency: z
    .enum(["none", "daily_mon_sat", "weekly", "custom"])
    .default("weekly"),
  due_date: z.string().nullable().optional(),
  estimated_minutes: z.number().int().min(0).max(1440).nullable().optional(),
  is_mandatory: z.boolean().default(true),
  allow_overlap: z.boolean().default(false),
  reminder_enabled: z.boolean().default(true),
  reminder_offsets_min: z.array(z.number().int().min(0).max(180)).default([15]),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const { data, error } = await auth.supabase
    .from("activities")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("is_archived", false)
    .order("sort_order", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ activities: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = createActivitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (input.due_date && isSundayDateKey(input.due_date)) {
    return NextResponse.json(
      { error: "Sunday is a dedicated rest day and cannot have scheduled tasks." },
      { status: 400 }
    );
  }

  const repeatDays = filterMonToSatWeekdays(input.repeat_days);
  if (input.mode === "timetable" && repeatDays.length === 0) {
    return NextResponse.json(
      { error: "Select at least one working day (Monday–Saturday)." },
      { status: 400 }
    );
  }

  const { durationMinutes, crossesMidnight } =
    input.mode === "timetable"
      ? calculateDurationMinutes(input.start_time, input.end_time, input.is_milestone)
      : {
          durationMinutes: input.estimated_minutes ?? 30,
          crossesMidnight: false,
        };

  // Overlap validation for timetable items
  if (input.mode === "timetable" && !input.is_milestone && !input.allow_overlap) {
    const { data: existingActs } = await auth.supabase
      .from("activities")
      .select("*")
      .eq("user_id", auth.user.id)
      .eq("mode", "timetable")
      .eq("is_archived", false);

    const candidateList = [
      ...((existingActs ?? []) as Activity[]).map((a) => ({
        id: a.id,
        title: a.title,
        startTime: a.start_time,
        endTime: a.end_time,
        isMilestone: a.is_milestone,
        allowOverlap: a.allow_overlap,
        repeatDays: a.repeat_days,
      })),
      {
        id: "new-candidate",
        title: input.title,
        startTime: input.start_time ?? null,
        endTime: input.end_time ?? null,
        isMilestone: input.is_milestone,
        allowOverlap: input.allow_overlap,
        repeatDays,
      },
    ];

    const conflicts = detectScheduleOverlaps(candidateList).filter(
      (o) => !o.allowed && (o.firstId === "new-candidate" || o.secondId === "new-candidate")
    );

    if (conflicts.length > 0) {
      const first = conflicts[0];
      const otherTitle =
        first.firstId === "new-candidate" ? first.secondTitle : first.firstTitle;
      return NextResponse.json(
        {
          error: `Overlaps with "${otherTitle}" by ${first.overlapMinutes} minutes. Enable "Allow overlap" if this is intentional.`,
          conflicts,
        },
        { status: 409 }
      );
    }
  }

  let routineId = input.routine_id ?? null;
  if (!routineId) {
    const { data: activeRoutine } = await auth.supabase
      .from("routines")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    routineId = activeRoutine?.id ?? null;
  }

  const { count } = await auth.supabase
    .from("activities")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id);

  const { data: created, error } = await auth.supabase
    .from("activities")
    .insert({
      user_id: auth.user.id,
      routine_id: routineId,
      category_id: input.category_id ?? null,
      title: input.title,
      description: input.description ?? null,
      mode: input.mode,
      start_time: input.mode === "timetable" ? input.start_time ?? null : null,
      end_time: input.mode === "timetable" ? input.end_time ?? null : null,
      is_milestone: input.is_milestone,
      crosses_midnight: crossesMidnight,
      duration_minutes: durationMinutes,
      priority: input.priority,
      repeat_days: repeatDays,
      repeat_frequency: input.repeat_frequency,
      due_date: input.due_date ?? null,
      estimated_minutes: input.estimated_minutes ?? durationMinutes,
      is_mandatory: input.is_mandatory,
      allow_overlap: input.allow_overlap,
      reminder_enabled: input.reminder_enabled,
      reminder_offsets_min: input.reminder_offsets_min,
      notes: input.notes ?? null,
      sort_order: (count ?? 0) + 1,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { data: profile } = await auth.supabase
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  const tz = profile?.timezone ?? "Asia/Kolkata";
  const today = getTodayDateKey(tz);
  const dates = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(today, i));
  if (input.due_date && !dates.includes(input.due_date)) {
    dates.push(input.due_date);
  }
  await materializeSchedulesForDates(auth.supabase, auth.user.id, dates, tz);

  return NextResponse.json({ activity: created }, { status: 201 });
}
