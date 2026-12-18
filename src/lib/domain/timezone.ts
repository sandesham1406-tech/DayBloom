import { getIsoWeekday, WEEKDAY_FULL_LABELS } from "./sunday";

export function getTodayDateKey(
  timezone = "Asia/Kolkata",
  now = new Date()
): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

export function getNowMinutesInTimezone(
  timezone = "Asia/Kolkata",
  now = new Date()
): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return (hour === 24 ? 0 : hour) * 60 + minute;
}

export function getCurrentClockParts(
  timezone = "Asia/Kolkata",
  clockFormat: "12h" | "24h" = "12h",
  now = new Date()
): {
  timeDisplay: string;
  dateDisplay: string;
  weekdayName: string;
  greeting: string;
  dateKey: string;
  nowMinutes: number;
} {
  const dateKey = getTodayDateKey(timezone, now);
  const nowMinutes = getNowMinutesInTimezone(timezone, now);
  const isoDay = getIsoWeekday(dateKey);
  const weekdayName = WEEKDAY_FULL_LABELS[isoDay] ?? "Day";

  const timeDisplay = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: clockFormat === "12h",
  }).format(now);

  const dateDisplay = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(now);

  const hour = Math.floor(nowMinutes / 60);
  let greeting = "Good evening";
  if (hour < 12) {
    greeting = "Good morning";
  } else if (hour < 17) {
    greeting = "Good afternoon";
  }

  return {
    timeDisplay,
    dateDisplay,
    weekdayName,
    greeting,
    dateKey,
    nowMinutes,
  };
}

export function timeStringToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();

  // Match 12h format: e.g. "05:50 AM", "12:00 AM", "1:30 PM"
  const twelveHourMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i.exec(trimmed);
  if (twelveHourMatch) {
    let hours = Number(twelveHourMatch[1]);
    const mins = Number(twelveHourMatch[2]);
    const meridiem = twelveHourMatch[3].toUpperCase();
    if (hours < 1 || hours > 12 || mins < 0 || mins > 59) return null;
    if (meridiem === "AM" && hours === 12) hours = 0;
    if (meridiem === "PM" && hours !== 12) hours += 12;
    return hours * 60 + mins;
  }

  // Match 24h format: "HH:mm" or "HH:mm:ss"
  const twentyFourMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (twentyFourMatch) {
    const hours = Number(twentyFourMatch[1]);
    const mins = Number(twentyFourMatch[2]);
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
    return hours * 60 + mins;
  }

  return null;
}

export function minutesToTimeString(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, "0");
  const mm = String(normalized % 60).padStart(2, "0");
  return `${hh}:${mm}:00`;
}

export function formatTimeDisplay(
  timeStr: string | null | undefined,
  clockFormat: "12h" | "24h" = "12h"
): string {
  const mins = timeStringToMinutes(timeStr);
  if (mins === null) return "Flexible";
  const hours24 = Math.floor(mins / 60);
  const mm = String(mins % 60).padStart(2, "0");

  if (clockFormat === "24h") {
    return `${String(hours24).padStart(2, "0")}:${mm}`;
  }

  const meridiem = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, "0")}:${mm} ${meridiem}`;
}

export function formatDateDisplay(
  dateKey: string,
  dateFormat: "DD MMM YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY" = "DD MMM YYYY"
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const [, yyyy, mm, dd] = match;
  if (dateFormat === "YYYY-MM-DD") return dateKey;
  if (dateFormat === "MM/DD/YYYY") return `${mm}/${dd}/${yyyy}`;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const monthLabel = months[Number(mm) - 1] ?? mm;
  return `${dd} ${monthLabel} ${yyyy}`;
}

/**
 * Converts a local dateKey + HH:mm(:ss) in an IANA timezone to a UTC ISO string.
 * Uses iterative offset refinement so DST transitions resolve cleanly.
 */
export function zonedDateTimeToUtcIso(
  dateKey: string,
  timeStr: string,
  timezone = "Asia/Kolkata"
): string {
  const mins = timeStringToMinutes(timeStr);
  if (mins === null) {
    throw new Error(`Invalid time string "${timeStr}"`);
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new Error(`Invalid date key "${dateKey}"`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Math.floor(mins / 60);
  const minute = mins % 60;

  const targetUtcWall = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = targetUtcWall;

  for (let i = 0; i < 3; i += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(guess));

    const getPart = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value ?? "0");
    const tzHour = getPart("hour") === 24 ? 0 : getPart("hour");
    const tzWall = Date.UTC(
      getPart("year"),
      getPart("month") - 1,
      getPart("day"),
      tzHour,
      getPart("minute"),
      getPart("second")
    );
    const diff = targetUtcWall - tzWall;
    if (diff === 0) break;
    guess += diff;
  }

  return new Date(guess).toISOString();
}
