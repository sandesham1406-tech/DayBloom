import type { ActivitySchedule, NotificationPreferences } from "@/types/daybloom";
import { isSundayDateKey } from "./sunday";
import { formatTimeDisplay, timeStringToMinutes, zonedDateTimeToUtcIso } from "./timezone";

export function isWithinQuietHours(
  timeMinutes: number,
  quietStartStr: string,
  quietEndStr: string
): boolean {
  const start = timeStringToMinutes(quietStartStr);
  const end = timeStringToMinutes(quietEndStr);
  if (start === null || end === null) return false;
  if (start === end) return false;
  if (start < end) {
    return timeMinutes >= start && timeMinutes < end;
  }
  // Overnight quiet hours e.g. 22:30 -> 05:15
  return timeMinutes >= start || timeMinutes < end;
}

export function buildReminderDedupeKey(
  scheduleId: string,
  channel: "whatsapp" | "in_app" | "browser",
  offsetMinutes: number,
  fireAtIso: string
): string {
  return `${scheduleId}:${channel}:${offsetMinutes}:${fireAtIso}`;
}

export function formatWhatsAppReminderText(params: {
  title: string;
  startTime: string | null;
  offsetMinutes: number;
  clockFormat?: "12h" | "24h";
  isOverdue?: boolean;
}): string {
  const {
    title,
    startTime,
    offsetMinutes,
    clockFormat = "12h",
    isOverdue = false,
  } = params;
  const formattedTime = formatTimeDisplay(startTime, clockFormat);

  if (isOverdue) {
    return `Your scheduled activity "${title}" (${formattedTime}) has passed. Would you like to mark it completed or record why it wasn't completed?`;
  }
  if (offsetMinutes === 0) {
    return `Your next activity is ${title}, scheduled right now (${formattedTime}).`;
  }
  const lower = title.toLowerCase();
  if (lower.includes("walk")) {
    return `Good morning! Your ${title} starts in ${offsetMinutes} minutes (${formattedTime}). Get ready!`;
  }
  if (lower.includes("study")) {
    return `Hey! Your ${title} session starts in ${offsetMinutes} minutes (${formattedTime}). Time to focus!`;
  }
  return `Reminder: ${title} starts in ${offsetMinutes} minutes (${formattedTime}).`;
}

export interface PlannedNotificationJob {
  schedule_id: string;
  scheduled_date: string;
  channel: "whatsapp" | "in_app" | "browser";
  offset_minutes: number;
  fire_at: string;
  dedupe_key: string;
  payload: Record<string, unknown>;
}

export function planReminderJobsForSchedule(params: {
  schedule: ActivitySchedule;
  prefs: NotificationPreferences;
  timezone: string;
  clockFormat?: "12h" | "24h";
}): PlannedNotificationJob[] {
  const { schedule, prefs, timezone, clockFormat = "12h" } = params;

  if (
    isSundayDateKey(schedule.scheduled_date) ||
    !schedule.reminder_enabled ||
    schedule.status !== "pending" ||
    schedule.is_excluded ||
    !schedule.start_time
  ) {
    return [];
  }

  const startMin = timeStringToMinutes(schedule.start_time);
  if (startMin === null) return [];

  const offsets =
    schedule.reminder_offsets_min?.length > 0
      ? schedule.reminder_offsets_min
      : prefs.default_offsets_min;

  const channels: Array<"whatsapp" | "in_app" | "browser"> = [];
  if (prefs.whatsapp_enabled) channels.push("whatsapp");
  if (prefs.in_app_enabled) channels.push("in_app");
  if (prefs.browser_enabled) channels.push("browser");

  const jobs: PlannedNotificationJob[] = [];

  for (const offset of offsets) {
    const fireMin = startMin - offset;
    if (fireMin < 0) continue; // Do not cross backward into Sunday or previous day unexpectedly

    if (
      prefs.quiet_hours_enabled &&
      isWithinQuietHours(fireMin, prefs.quiet_hours_start, prefs.quiet_hours_end)
    ) {
      continue;
    }

    const hh = String(Math.floor(fireMin / 60)).padStart(2, "0");
    const mm = String(fireMin % 60).padStart(2, "0");
    const fireAt = zonedDateTimeToUtcIso(
      schedule.scheduled_date,
      `${hh}:${mm}:00`,
      timezone
    );

    const messageText = formatWhatsAppReminderText({
      title: schedule.title_snapshot,
      startTime: schedule.start_time,
      offsetMinutes: offset,
      clockFormat,
    });

    for (const channel of channels) {
      jobs.push({
        schedule_id: schedule.id,
        scheduled_date: schedule.scheduled_date,
        channel,
        offset_minutes: offset,
        fire_at: fireAt,
        dedupe_key: buildReminderDedupeKey(schedule.id, channel, offset, fireAt),
        payload: {
          title: schedule.title_snapshot,
          start_time: schedule.start_time,
          offset_minutes: offset,
          message: messageText,
        },
      });
    }
  }

  return jobs;
}

export function getNextRetryTimestamp(attempts: number, now = new Date()): string {
  const backoffMinutes = [5, 15, 45][Math.min(attempts, 2)] ?? 45;
  return new Date(now.getTime() + backoffMinutes * 60 * 1000).toISOString();
}
