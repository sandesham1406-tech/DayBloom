import React from "react";
import { redirect } from "next/navigation";
import { addDaysToDateKey } from "@/lib/domain/sunday";
import { getTodayDateKey } from "@/lib/domain/timezone";
import { isEmailAllowed } from "@/lib/server/access";
import { ensureUserBootstrapped } from "@/lib/server/bootstrap";
import { getSupabaseEnv, getWhatsAppEnv } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import {
  DayBloomProvider,
  type InitialAppData,
} from "@/components/providers/DayBloomProvider";
import type {
  Activity,
  ActivityHistoryEntry,
  ActivitySchedule,
  Category,
  InAppNotification,
  MissedActivityReason,
  NotificationLog,
  NotificationPreferences,
  RoutineTemplate,
  UserProfile,
  UserSettings,
} from "@/types/daybloom";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    redirect("/");
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    redirect("/");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  if (!isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    redirect("/login?error=private_access_denied");
  }

  const { timezone } = await ensureUserBootstrapped(supabase, user);
  const today = getTodayDateKey(timezone);
  const rangeStart = addDaysToDateKey(today, -45);
  const rangeEnd = addDaysToDateKey(today, 14);

  const [
    profRes,
    setRes,
    catRes,
    actRes,
    tplRes,
    schedRes,
    compRes,
    reasonRes,
    histRes,
    prefRes,
    inAppRes,
    logRes,
  ] = await Promise.all([
    supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("categories")
      .select("*")
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("activities")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_archived", false)
      .order("sort_order", { ascending: true }),
    supabase
      .from("routine_templates")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("activity_schedules")
      .select("*")
      .eq("user_id", user.id)
      .gte("scheduled_date", rangeStart)
      .lte("scheduled_date", rangeEnd)
      .order("scheduled_date", { ascending: true })
      .order("sort_order", { ascending: true }),
    supabase
      .from("activity_completions")
      .select("*")
      .eq("user_id", user.id)
      .gte("scheduled_date", rangeStart)
      .lte("scheduled_date", rangeEnd),
    supabase
      .from("missed_activity_reasons")
      .select("*")
      .eq("user_id", user.id)
      .order("recorded_at", { ascending: false })
      .limit(200),
    supabase
      .from("activity_history")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("notification_preferences")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("in_app_notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("notification_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const compMap = new Map(
    (compRes.data ?? []).map((c: { schedule_id: string }) => [c.schedule_id, c])
  );
  const reasons = (reasonRes.data ?? []) as MissedActivityReason[];
  const reasonMap = new Map(reasons.map((r) => [r.schedule_id, r]));

  const schedules = ((schedRes.data ?? []) as ActivitySchedule[]).map((s) => ({
    ...s,
    completion: (compMap.get(s.id) as ActivitySchedule["completion"]) ?? null,
    missed_reason: reasonMap.get(s.id) ?? null,
  }));

  const waEnv = getWhatsAppEnv();

  const initialData: InitialAppData = {
    userId: user.id,
    profile: (profRes.data as UserProfile | null) ?? null,
    settings: (setRes.data as UserSettings | null) ?? null,
    categories: (catRes.data ?? []) as Category[],
    activities: (actRes.data ?? []) as Activity[],
    templates: (tplRes.data ?? []) as RoutineTemplate[],
    schedules,
    missedReasons: reasons,
    history: (histRes.data ?? []) as ActivityHistoryEntry[],
    notificationPrefs: (prefRes.data as NotificationPreferences | null) ?? null,
    inAppNotifications: (inAppRes.data ?? []) as InAppNotification[],
    notificationLogs: (logRes.data ?? []) as NotificationLog[],
    whatsappEnv: {
      configured: waEnv.isConfigured,
      provider: waEnv.provider,
      reminderTemplate: waEnv.reminderTemplate,
      templateLanguage: waEnv.templateLanguage,
    },
  };

  return (
    <DayBloomProvider initialData={initialData}>
      <AppShell>{children}</AppShell>
    </DayBloomProvider>
  );
}
