"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { addDaysToDateKey, isSundayDateKey } from "@/lib/domain/sunday";
import {
  getCurrentClockParts,
  getNowMinutesInTimezone,
  getTodayDateKey,
} from "@/lib/domain/timezone";
import type {
  Activity,
  ActivityHistoryEntry,
  ActivitySchedule,
  Category,
  InAppNotification,
  MissedActivityReason,
  MissedReasonCategory,
  NotificationLog,
  NotificationPreferences,
  RoutineTemplate,
  UserProfile,
  UserSettings,
} from "@/types/daybloom";

export interface CompletionPayload {
  schedule_id: string;
  status: "completed" | "partially_completed" | "missed";
  completion_pct?: number;
  completed_portion?: string | null;
  remaining_portion?: string | null;
  actual_duration_minutes?: number | null;
  notes?: string | null;
  reason_category?: MissedReasonCategory;
  written_explanation?: string;
  rescheduled?: boolean;
  rescheduled_to_date?: string | null;
}

export interface AlertBannerState {
  id: number;
  message: string;
  type: "success" | "error" | "info" | "warning";
}

interface DayBloomContextValue {
  userId: string;
  profile: UserProfile | null;
  settings: UserSettings | null;
  categories: Category[];
  activities: Activity[];
  templates: RoutineTemplate[];
  schedules: ActivitySchedule[];
  missedReasons: MissedActivityReason[];
  history: ActivityHistoryEntry[];
  notificationPrefs: NotificationPreferences | null;
  inAppNotifications: InAppNotification[];
  notificationLogs: NotificationLog[];
  whatsappEnv: {
    configured: boolean;
    provider: "meta" | "twilio";
    reminderTemplate: string;
    templateLanguage: string;
  };
  todayDateKey: string;
  nowMinutes: number;
  isSundayToday: boolean;
  clockParts: ReturnType<typeof getCurrentClockParts>;
  isLoading: boolean;
  toast: AlertBannerState | null;
  dismissToast: () => void;
  showToast: (
    message: string,
    type?: "success" | "error" | "info" | "warning"
  ) => void;
  refreshAll: () => Promise<void>;
  ensureScheduleWindow: (start: string, end: string) => Promise<void>;
  updateCompletion: (payload: CompletionPayload) => Promise<boolean>;
}

const DayBloomContext = createContext<DayBloomContextValue | null>(null);

export function useDayBloom() {
  const ctx = useContext(DayBloomContext);
  if (!ctx) {
    throw new Error("useDayBloom must be used within DayBloomProvider");
  }
  return ctx;
}

export interface InitialAppData {
  userId: string;
  profile: UserProfile | null;
  settings: UserSettings | null;
  categories: Category[];
  activities: Activity[];
  templates: RoutineTemplate[];
  schedules: ActivitySchedule[];
  missedReasons: MissedActivityReason[];
  history: ActivityHistoryEntry[];
  notificationPrefs: NotificationPreferences | null;
  inAppNotifications: InAppNotification[];
  notificationLogs: NotificationLog[];
  whatsappEnv: {
    configured: boolean;
    provider: "meta" | "twilio";
    reminderTemplate: string;
    templateLanguage: string;
  };
}

export function DayBloomProvider({
  initialData,
  children,
}: {
  initialData: InitialAppData;
  children: React.ReactNode;
}) {
  const [profile, setProfile] = useState<UserProfile | null>(initialData.profile);
  const [settings, setSettings] = useState<UserSettings | null>(initialData.settings);
  const [categories, setCategories] = useState<Category[]>(initialData.categories);
  const [activities, setActivities] = useState<Activity[]>(initialData.activities);
  const [templates, setTemplates] = useState<RoutineTemplate[]>(initialData.templates);
  const [schedules, setSchedules] = useState<ActivitySchedule[]>(initialData.schedules);
  const [missedReasons, setMissedReasons] = useState<MissedActivityReason[]>(
    initialData.missedReasons
  );
  const [history, setHistory] = useState<ActivityHistoryEntry[]>(initialData.history);
  const [notificationPrefs, setNotificationPrefs] =
    useState<NotificationPreferences | null>(initialData.notificationPrefs);
  const [inAppNotifications, setInAppNotifications] = useState<
    InAppNotification[]
  >(initialData.inAppNotifications);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLog[]>(
    initialData.notificationLogs
  );
  const [whatsappEnv] = useState(initialData.whatsappEnv);
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState<AlertBannerState | null>(null);
  const [now, setNow] = useState(() => new Date());
  const loadedWindowsRef = useRef<Set<string>>(new Set());
  const lastLocalWriteRef = useRef<number>(0);

  const timezone = profile?.timezone || "Asia/Kolkata";
  const clockFormat = settings?.clock_format || "12h";

  const dismissToast = useCallback(() => setToast(null), []);

  const showToast = useCallback(
    (
      message: string,
      type: "success" | "error" | "info" | "warning" = "success"
    ) => {
      const id = Date.now();
      setToast({ id, message, type });
      setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, 4500);
    },
    []
  );

  // Live clock tick every 1 second for live display & buffer lock checks
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Theme application
  useEffect(() => {
    const theme = settings?.theme ?? "light";
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else if (theme === "light") {
      root.classList.remove("dark");
    } else {
      const prefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches;
      root.classList.toggle("dark", prefersDark);
    }
  }, [settings?.theme]);

  const todayDateKey = useMemo(
    () => getTodayDateKey(timezone, now),
    [timezone, now]
  );
  const nowMinutes = useMemo(
    () => getNowMinutesInTimezone(timezone, now),
    [timezone, now]
  );
  const isSundayToday = useMemo(
    () => isSundayDateKey(todayDateKey),
    [todayDateKey]
  );
  const clockParts = useMemo(
    () => getCurrentClockParts(timezone, clockFormat, now),
    [timezone, clockFormat, now]
  );

  const refreshAll = useCallback(async () => {
    if (!getSupabaseEnv().isConfigured) return;
    setIsLoading(true);
    try {
      const supabase = createClient();
      const rangeStart = addDaysToDateKey(todayDateKey, -45);
      const rangeEnd = addDaysToDateKey(todayDateKey, 14);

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
        notifRes,
      ] = await Promise.all([
        supabase
          .from("user_profiles")
          .select("*")
          .eq("user_id", initialData.userId)
          .maybeSingle(),
        supabase
          .from("user_settings")
          .select("*")
          .eq("user_id", initialData.userId)
          .maybeSingle(),
        supabase
          .from("categories")
          .select("*")
          .eq("user_id", initialData.userId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("activities")
          .select("*")
          .eq("user_id", initialData.userId)
          .eq("is_archived", false)
          .order("sort_order", { ascending: true }),
        supabase
          .from("routine_templates")
          .select("*")
          .eq("user_id", initialData.userId)
          .order("created_at", { ascending: true }),
        supabase
          .from("activity_schedules")
          .select("*")
          .eq("user_id", initialData.userId)
          .gte("scheduled_date", rangeStart)
          .lte("scheduled_date", rangeEnd)
          .order("scheduled_date", { ascending: true })
          .order("sort_order", { ascending: true }),
        supabase
          .from("activity_completions")
          .select("*")
          .eq("user_id", initialData.userId)
          .gte("scheduled_date", rangeStart)
          .lte("scheduled_date", rangeEnd),
        supabase
          .from("missed_activity_reasons")
          .select("*")
          .eq("user_id", initialData.userId)
          .order("recorded_at", { ascending: false })
          .limit(200),
        supabase
          .from("activity_history")
          .select("*")
          .eq("user_id", initialData.userId)
          .order("created_at", { ascending: false })
          .limit(100),
        fetch("/api/notifications").then((r) => r.json()),
      ]);

      if (profRes.data) setProfile(profRes.data as UserProfile);
      if (setRes.data) setSettings(setRes.data as UserSettings);
      if (catRes.data) setCategories(catRes.data as Category[]);
      if (actRes.data) setActivities(actRes.data as Activity[]);
      if (tplRes.data) setTemplates(tplRes.data as RoutineTemplate[]);

      const compMap = new Map(
        (compRes.data ?? []).map((c: { schedule_id: string }) => [
          c.schedule_id,
          c,
        ])
      );
      const reasonsList = (reasonRes.data ?? []) as MissedActivityReason[];
      setMissedReasons(reasonsList);
      const reasonMap = new Map(reasonsList.map((r) => [r.schedule_id, r]));

      if (schedRes.data) {
        setSchedules(
          (schedRes.data as ActivitySchedule[]).map((s) => ({
            ...s,
            completion:
              (compMap.get(s.id) as ActivitySchedule["completion"]) ?? null,
            missed_reason: reasonMap.get(s.id) ?? null,
          }))
        );
      }
      if (histRes.data) setHistory(histRes.data as ActivityHistoryEntry[]);
      if (notifRes?.preferences) setNotificationPrefs(notifRes.preferences);
      if (notifRes?.inAppNotifications)
        setInAppNotifications(notifRes.inAppNotifications);
      if (notifRes?.logs) setNotificationLogs(notifRes.logs);
    } finally {
      setIsLoading(false);
    }
  }, [initialData.userId, todayDateKey]);

  const ensureScheduleWindow = useCallback(
    async (start: string, end: string) => {
      const key = `${start}:${end}`;
      if (loadedWindowsRef.current.has(key)) return;
      loadedWindowsRef.current.add(key);

      const res = await fetch(
        `/api/schedules?start=${encodeURIComponent(start)}&end=${encodeURIComponent(
          end
        )}`
      );
      if (!res.ok) return;
      const json = (await res.json()) as { schedules?: ActivitySchedule[] };
      if (!json.schedules) return;

      setSchedules((prev) => {
        const map = new Map(prev.map((s) => [s.id, s]));
        for (const item of json.schedules ?? []) {
          map.set(item.id, item);
        }
        return Array.from(map.values()).sort((a, b) =>
          a.scheduled_date === b.scheduled_date
            ? a.sort_order - b.sort_order
            : a.scheduled_date.localeCompare(b.scheduled_date)
        );
      });
    },
    []
  );

  // Supabase Realtime subscription across all core tables + browser notification fallback
  useEffect(() => {
    if (!getSupabaseEnv().isConfigured) return;
    const supabase = createClient();
    const handleRemoteChange = () => {
      if (Date.now() - lastLocalWriteRef.current < 2500) return;
      void refreshAll();
    };

    const channel = supabase
      .channel(`daybloom-realtime-${initialData.userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "activity_schedules",
          filter: `user_id=eq.${initialData.userId}`,
        },
        handleRemoteChange
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "activity_completions",
          filter: `user_id=eq.${initialData.userId}`,
        },
        handleRemoteChange
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "daily_productivity",
          filter: `user_id=eq.${initialData.userId}`,
        },
        handleRemoteChange
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "activities",
          filter: `user_id=eq.${initialData.userId}`,
        },
        handleRemoteChange
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "categories",
          filter: `user_id=eq.${initialData.userId}`,
        },
        handleRemoteChange
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "missed_activity_reasons",
          filter: `user_id=eq.${initialData.userId}`,
        },
        handleRemoteChange
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "in_app_notifications",
          filter: `user_id=eq.${initialData.userId}`,
        },
        (payload: { new?: { title?: string; body?: string } }) => {
          if (
            notificationPrefs?.browser_enabled &&
            typeof window !== "undefined" &&
            "Notification" in window &&
            window.Notification.permission === "granted" &&
            payload.new?.title
          ) {
            new window.Notification(payload.new.title, {
              body: payload.new.body ?? "",
            });
          }
          handleRemoteChange();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "in_app_notifications",
          filter: `user_id=eq.${initialData.userId}`,
        },
        handleRemoteChange
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "in_app_notifications",
          filter: `user_id=eq.${initialData.userId}`,
        },
        handleRemoteChange
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [initialData.userId, notificationPrefs?.browser_enabled, refreshAll]);

  // Periodically auto-lock expired 30-min buffers on the server
  useEffect(() => {
    const id = setInterval(() => {
      void fetch("/api/schedules/auto-lock", { method: "POST" })
        .then((r) => r.json())
        .then((json: { lockedCount?: number }) => {
          if (json?.lockedCount && json.lockedCount > 0) {
            void refreshAll();
          }
        })
        .catch(() => null);
    }, 60_000);
    return () => clearInterval(id);
  }, [refreshAll]);

  const updateCompletion = useCallback(
    async (payload: CompletionPayload): Promise<boolean> => {
      const target = schedules.find((s) => s.id === payload.schedule_id);
      if (!target) return false;

      if (target.status !== "pending") {
        showToast(
          `"${target.title_snapshot}" is already locked and cannot be changed.`,
          "warning"
        );
        return false;
      }

      const previousSnapshot = [...schedules];
      lastLocalWriteRef.current = Date.now();

      // Instant optimistic UI update
      setSchedules((prev) =>
        prev.map((item) =>
          item.id === payload.schedule_id
            ? {
                ...item,
                status: payload.status,
                completion: {
                  id: item.completion?.id ?? "optimistic",
                  user_id: item.user_id,
                  schedule_id: item.id,
                  activity_id: item.activity_id,
                  scheduled_date: item.scheduled_date,
                  status: payload.status,
                  completion_pct:
                    payload.status === "completed"
                      ? 100
                      : payload.status === "partially_completed"
                      ? payload.completion_pct ?? 50
                      : 0,
                  completed_portion: payload.completed_portion ?? null,
                  remaining_portion: payload.remaining_portion ?? null,
                  notes: payload.notes ?? null,
                  actual_duration_minutes: payload.actual_duration_minutes ?? null,
                  completed_at:
                    payload.status === "completed"
                      ? new Date().toISOString()
                      : null,
                },
              }
            : item
        )
      );

      const res = await fetch("/api/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        schedule?: ActivitySchedule;
        missed_reason?: MissedActivityReason | null;
        history_entry?: ActivityHistoryEntry | null;
      };

      if (!res.ok) {
        setSchedules(previousSnapshot);
        showToast(json.error ?? "Could not save activity update.", "error");
        return false;
      }

      // Sync exact server response locally without firing 11 extra refresh queries
      if (json.schedule) {
        setSchedules((prev) =>
          prev.map((item) =>
            item.id === json.schedule!.id ? json.schedule! : item
          )
        );
      }
      if (json.missed_reason) {
        setMissedReasons((prev) => [
          json.missed_reason!,
          ...prev.filter((r) => r.id !== json.missed_reason!.id),
        ]);
      }
      if (json.history_entry) {
        setHistory((prev) => [json.history_entry!, ...prev]);
      }

      return true;
    },
    [schedules, showToast]
  );

  const value: DayBloomContextValue = {
    userId: initialData.userId,
    profile,
    settings,
    categories,
    activities,
    templates,
    schedules,
    missedReasons,
    history,
    notificationPrefs,
    inAppNotifications,
    notificationLogs,
    whatsappEnv,
    todayDateKey,
    nowMinutes,
    isSundayToday,
    clockParts,
    isLoading,
    toast,
    dismissToast,
    showToast,
    refreshAll,
    ensureScheduleWindow,
    updateCompletion,
  };

  return (
    <DayBloomContext.Provider value={value}>{children}</DayBloomContext.Provider>
  );
}
