import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  buildSeedActivityRows,
  INITIAL_CATEGORIES,
  INITIAL_ROUTINE_TEMPLATES,
} from "@/lib/domain/seed";
import { ACTIVE_WEEKDAYS, addDaysToDateKey, isSundayDateKey } from "@/lib/domain/sunday";
import { getTodayDateKey } from "@/lib/domain/timezone";
import {
  autoLockExpiredSchedules,
  materializeSchedulesForDates,
} from "./schedules";

export async function ensureUserBootstrapped(
  supabase: SupabaseClient,
  user: User
): Promise<{ timezone: string }> {
  // Check if profile already exists
  const { data: existingProfile } = await supabase
    .from("user_profiles")
    .select("id, timezone, onboarding_completed")
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingProfile?.onboarding_completed) {
    const tz = existingProfile.timezone || "Asia/Kolkata";
    const today = getTodayDateKey(tz);

    // Fast path: only materialize if today (Mon-Sat) has no schedules yet
    if (!isSundayDateKey(today)) {
      const { count } = await supabase
        .from("activity_schedules")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("scheduled_date", today);

      if (!count || count === 0) {
        const weekWindow = Array.from({ length: 7 }, (_, i) =>
          addDaysToDateKey(today, i)
        );
        await materializeSchedulesForDates(supabase, user.id, weekWindow, tz);
      }
    }

    await autoLockExpiredSchedules(supabase, user.id, tz);
    return { timezone: tz };
  }

  const timezone =
    (user.user_metadata?.timezone as string | undefined) || "Asia/Kolkata";
  const fullName =
    (user.user_metadata?.full_name as string | undefined)?.trim() || "Bhondhuu";
  const email = user.email ?? "";

  // Ensure public.users exists
  await supabase
    .from("users")
    .upsert({ id: user.id, email }, { onConflict: "id" });

  // 1. User profile
  await supabase.from("user_profiles").upsert(
    {
      user_id: user.id,
      full_name: fullName,
      email,
      timezone,
      preferred_language: "en",
      preferred_reminder_channel: "whatsapp",
      whatsapp_country_code: "+91",
      dha_label: "Dhaa",
      onboarding_completed: true,
    },
    { onConflict: "user_id" }
  );

  // 2. User settings
  await supabase.from("user_settings").upsert(
    {
      user_id: user.id,
      date_format: "DD MMM YYYY",
      clock_format: "12h",
      theme: "light",
      default_routine_mode: "timetable",
      use_priority_weights: false,
      ai_insights_enabled: true,
      weekly_report_day: 6,
    },
    { onConflict: "user_id" }
  );

  // 3. Notification preferences
  await supabase.from("notification_preferences").upsert(
    {
      user_id: user.id,
      whatsapp_enabled: false,
      in_app_enabled: true,
      browser_enabled: false,
      default_offsets_min: [15, 5],
      quiet_hours_enabled: true,
      quiet_hours_start: "22:30:00",
      quiet_hours_end: "05:15:00",
      overdue_nudge_enabled: true,
      daily_summary_enabled: true,
      daily_summary_time: "21:30:00",
    },
    { onConflict: "user_id" }
  );

  // 4. Categories (idempotent via unique (user_id, slug))
  await supabase.from("categories").upsert(
    INITIAL_CATEGORIES.map((c) => ({
      user_id: user.id,
      name: c.name,
      slug: c.slug,
      color: c.color,
      icon: c.icon,
      is_default: true,
      sort_order: c.sortOrder,
    })),
    { onConflict: "user_id,slug" }
  );

  const { data: categories } = await supabase
    .from("categories")
    .select("id, slug")
    .eq("user_id", user.id);

  const categoryMap = new Map<string, string>(
    (categories ?? []).map((c: { id: string; slug: string }) => [c.slug, c.id])
  );

  // 5. Routine Templates
  await supabase.from("routine_templates").upsert(
    INITIAL_ROUTINE_TEMPLATES.map((t) => ({
      user_id: user.id,
      name: t.name,
      description: t.description,
      template_key: t.templateKey,
      mode: t.mode,
      is_active: t.isActive,
      is_system_default: true,
      items: t.items,
    })),
    { onConflict: "user_id,template_key" }
  );

  // 6. Primary Routine + Mon-Sat routine days + Preloaded 13 editable activities
  const { data: existingRoutine } = await supabase
    .from("routines")
    .select("id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  let routineId = existingRoutine?.id as string | undefined;

  if (!routineId) {
    const { data: createdRoutine } = await supabase
      .from("routines")
      .insert({
        user_id: user.id,
        name: "My Daily Routine",
        description: "Monday–Saturday personalized timetable (Sunday Rest Day)",
        mode: "timetable",
        is_active: true,
        allow_overlap_default: false,
      })
      .select("id")
      .single();

    routineId = createdRoutine?.id;
  }

  if (routineId) {
    await supabase.from("routine_days").upsert(
      ACTIVE_WEEKDAYS.map((weekday) => ({
        user_id: user.id,
        routine_id: routineId,
        weekday,
        is_active: true,
      })),
      { onConflict: "routine_id,weekday" }
    );

    const { count: activityCount } = await supabase
      .from("activities")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);

    if (!activityCount || activityCount === 0) {
      const seedRows = buildSeedActivityRows(user.id, routineId, categoryMap);
      await supabase.from("activities").insert(seedRows);
    }
  }

  // 7. Materialize schedules for today + next 6 days (skipping Sunday)
  const today = getTodayDateKey(timezone);
  const weekWindow = Array.from({ length: 7 }, (_, i) =>
    addDaysToDateKey(today, i)
  );
  await materializeSchedulesForDates(supabase, user.id, weekWindow, timezone);

  return { timezone };
}
