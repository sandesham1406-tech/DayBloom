import type { SupabaseClient } from "@supabase/supabase-js";
import { planReminderJobsForSchedule } from "@/lib/domain/reminders";
import { getTaskLockStatus } from "@/lib/domain/schedule";
import { calculateDailyProductivity, DEFAULT_PRIORITY_WEIGHTS } from "@/lib/domain/scoring";
import {
  filterMonToSatDates,
  getIsoWeekday,
  isSundayDateKey,
} from "@/lib/domain/sunday";
import { getNowMinutesInTimezone, getTodayDateKey } from "@/lib/domain/timezone";
import type {
  Activity,
  ActivitySchedule,
  Category,
  NotificationPreferences,
  PriorityWeights,
} from "@/types/daybloom";

export async function materializeSchedulesForDates(
  supabase: SupabaseClient,
  userId: string,
  dateKeys: string[],
  timezone: string
): Promise<void> {
  const workingDates = filterMonToSatDates(dateKeys);
  if (workingDates.length === 0) return;

  const [activitiesRes, categoriesRes, existingRes, prefsRes, settingsRes] =
    await Promise.all([
      supabase
        .from("activities")
        .select("*")
        .eq("user_id", userId)
        .eq("is_archived", false)
        .order("sort_order", { ascending: true }),
      supabase.from("categories").select("*").eq("user_id", userId),
      supabase
        .from("activity_schedules")
        .select("id, activity_id, scheduled_date")
        .eq("user_id", userId)
        .in("scheduled_date", workingDates),
      supabase
        .from("notification_preferences")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("user_settings")
        .select("clock_format")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

  const activities = (activitiesRes.data ?? []) as Activity[];
  const categories = (categoriesRes.data ?? []) as Category[];
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const existingKeys = new Set(
    (existingRes.data ?? []).map(
      (row: { activity_id: string | null; scheduled_date: string }) =>
        `${row.activity_id ?? "none"}:${row.scheduled_date}`
    )
  );

  const toInsert: Array<Record<string, unknown>> = [];

  for (const dateKey of workingDates) {
    const isoDay = getIsoWeekday(dateKey);
    for (const act of activities) {
      if (existingKeys.has(`${act.id}:${dateKey}`)) continue;

      const matchesDay =
        act.mode === "timetable"
          ? act.repeat_days.includes(isoDay)
          : act.due_date
          ? act.due_date === dateKey
          : act.repeat_days.includes(isoDay);

      if (!matchesDay) continue;

      const cat = act.category_id ? categoryMap.get(act.category_id) : undefined;
      toInsert.push({
        user_id: userId,
        activity_id: act.id,
        category_id: act.category_id,
        scheduled_date: dateKey,
        title_snapshot: act.title,
        description_snapshot: act.description,
        category_name_snapshot: cat?.name ?? "Personal Tasks",
        category_color_snapshot: cat?.color ?? "#87CEEB",
        category_icon_snapshot: cat?.icon ?? "Sparkles",
        mode: act.mode,
        start_time: act.start_time,
        end_time: act.end_time,
        is_milestone: act.is_milestone,
        crosses_midnight: act.crosses_midnight,
        duration_minutes: act.duration_minutes,
        priority: act.priority,
        is_mandatory: act.is_mandatory,
        is_excluded: false,
        reminder_enabled: act.reminder_enabled,
        reminder_offsets_min: act.reminder_offsets_min,
        notes: act.notes,
        status: "pending",
        sort_order: act.sort_order,
      });
    }
  }

  if (toInsert.length > 0) {
    const { data: inserted } = await supabase
      .from("activity_schedules")
      .insert(toInsert)
      .select("*");

    const prefs = prefsRes.data as NotificationPreferences | null;
    const clockFormat =
      (settingsRes.data?.clock_format as "12h" | "24h" | undefined) ?? "12h";

    if (inserted && prefs) {
      const nowIso = new Date().toISOString();
      const jobs = (inserted as ActivitySchedule[])
        .flatMap((sched) =>
          planReminderJobsForSchedule({
            schedule: sched,
            prefs,
            timezone,
            clockFormat,
          })
        )
        .filter((j) => j.fire_at > nowIso)
        .map((j) => ({
          user_id: userId,
          ...j,
          status: "pending",
        }));

      if (jobs.length > 0) {
        await supabase
          .from("notification_jobs")
          .upsert(jobs, { onConflict: "dedupe_key", ignoreDuplicates: true });
      }
    }
  }
}

export async function syncNotificationJobsForSchedule(
  supabase: SupabaseClient,
  userId: string,
  schedule: ActivitySchedule,
  timezone: string,
  clockFormat: "12h" | "24h" = "12h"
): Promise<void> {
  // Cancel existing pending jobs for this schedule
  await supabase
    .from("notification_jobs")
    .update({ status: "cancelled" })
    .eq("user_id", userId)
    .eq("schedule_id", schedule.id)
    .eq("status", "pending");

  if (
    isSundayDateKey(schedule.scheduled_date) ||
    schedule.status !== "pending" ||
    schedule.is_excluded ||
    !schedule.reminder_enabled
  ) {
    return;
  }

  const { data: prefs } = await supabase
    .from("notification_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!prefs) return;

  const nowIso = new Date().toISOString();
  const planned = planReminderJobsForSchedule({
    schedule,
    prefs: prefs as NotificationPreferences,
    timezone,
    clockFormat,
  }).filter((j) => j.fire_at > nowIso);

  if (planned.length > 0) {
    await supabase.from("notification_jobs").upsert(
      planned.map((j) => ({ user_id: userId, ...j, status: "pending" })),
      { onConflict: "dedupe_key", ignoreDuplicates: true }
    );
  }
}

export async function recalculateAndSaveDailyProductivity(
  supabase: SupabaseClient,
  userId: string,
  dateKey: string,
  timezone: string
) {
  if (isSundayDateKey(dateKey)) return null;

  const [schedulesRes, completionsRes, settingsRes] = await Promise.all([
    supabase
      .from("activity_schedules")
      .select("*")
      .eq("user_id", userId)
      .eq("scheduled_date", dateKey),
    supabase
      .from("activity_completions")
      .select("*")
      .eq("user_id", userId)
      .eq("scheduled_date", dateKey),
    supabase
      .from("user_settings")
      .select("use_priority_weights, priority_weights")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const compMap = new Map(
    (completionsRes.data ?? []).map((c: { schedule_id: string }) => [
      c.schedule_id,
      c,
    ])
  );
  const schedules = ((schedulesRes.data ?? []) as ActivitySchedule[]).map(
    (s) => ({
      ...s,
      completion: (compMap.get(s.id) as ActivitySchedule["completion"]) ?? null,
    })
  );

  const snapshot = calculateDailyProductivity({
    dateKey,
    schedules,
    todayDateKey: getTodayDateKey(timezone),
    nowMinutes: getNowMinutesInTimezone(timezone),
    timezone,
    usePriorityWeights: Boolean(settingsRes.data?.use_priority_weights),
    priorityWeights:
      (settingsRes.data?.priority_weights as PriorityWeights | undefined) ??
      DEFAULT_PRIORITY_WEIGHTS,
  });

  if (!snapshot) return null;

  await supabase.from("daily_productivity").upsert(
    {
      user_id: userId,
      ...snapshot,
    },
    { onConflict: "user_id,productivity_date" }
  );

  return snapshot;
}

/**
 * Finds pending schedules whose start->end + 30-min update buffer has expired
 * and locks them cleanly as 'missed' with reason 'Not updated within time window'.
 */
export async function autoLockExpiredSchedules(
  supabase: SupabaseClient,
  userId: string,
  timezone: string
): Promise<number> {
  const today = getTodayDateKey(timezone);
  const nowMinutes = getNowMinutesInTimezone(timezone);

  const { data: pendingRows } = await supabase
    .from("activity_schedules")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "pending")
    .lte("scheduled_date", today);

  const expired = ((pendingRows ?? []) as ActivitySchedule[]).filter(
    (s) =>
      !isSundayDateKey(s.scheduled_date) &&
      getTaskLockStatus(s, today, nowMinutes).shouldAutoMarkMissed
  );

  if (expired.length === 0) return 0;

  const expiredIds = expired.map((s) => s.id);
  const nowIso = new Date().toISOString();

  await Promise.all([
    supabase
      .from("activity_schedules")
      .update({ status: "missed" })
      .in("id", expiredIds)
      .eq("user_id", userId),
    supabase.from("activity_completions").upsert(
      expired.map((s) => ({
        user_id: userId,
        schedule_id: s.id,
        activity_id: s.activity_id,
        scheduled_date: s.scheduled_date,
        status: "missed",
        completion_pct: 0,
      })),
      { onConflict: "schedule_id" }
    ),
    supabase.from("missed_activity_reasons").upsert(
      expired.map((s) => ({
        user_id: userId,
        schedule_id: s.id,
        activity_id: s.activity_id,
        scheduled_date: s.scheduled_date,
        scheduled_start: s.start_time,
        scheduled_end: s.end_time,
        reason_category: "Not updated within time window",
        written_explanation:
          "Automatically locked as missed because it was not updated within the 30-minute window.",
        rescheduled: false,
        recorded_at: nowIso,
      })),
      { onConflict: "schedule_id" }
    ),
    supabase.from("activity_history").insert(
      expired.map((s) => ({
        user_id: userId,
        schedule_id: s.id,
        activity_id: s.activity_id,
        scheduled_date: s.scheduled_date,
        action: "auto_locked_missed",
        previous_status: "pending",
        new_status: "missed",
        note: "Auto-locked after 30-minute update buffer closed.",
      }))
    ),
    supabase
      .from("notification_jobs")
      .update({ status: "cancelled" })
      .in("schedule_id", expiredIds)
      .eq("status", "pending"),
  ]);

  const affectedDates = Array.from(new Set(expired.map((s) => s.scheduled_date)));
  await Promise.all(
    affectedDates.map((dk) =>
      recalculateAndSaveDailyProductivity(supabase, userId, dk, timezone)
    )
  );

  return expired.length;
}

