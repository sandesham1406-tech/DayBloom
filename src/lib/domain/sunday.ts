export const REST_DAY_MESSAGE =
  "Sunday is yours. Take a breath, recharge, and enjoy your day. 💗";

export const ACTIVE_WEEKDAYS = [1, 2, 3, 4, 5, 6] as const;

export const WEEKDAY_SHORT_LABELS: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  7: "Sun",
};

export const WEEKDAY_FULL_LABELS: Record<number, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
  7: "Sunday",
};

export function parseDateKeyUtc(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new Error(`Invalid date key "${dateKey}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const date = parseDateKeyUtc(dateKey);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return formatUtcDateKey(date);
}

/**
 * Returns ISO weekday: 1 = Monday, ..., 6 = Saturday, 7 = Sunday.
 */
export function getIsoWeekday(dateKey: string): number {
  const day = parseDateKeyUtc(dateKey).getUTCDay();
  return day === 0 ? 7 : day;
}

export function isSundayDateKey(dateKey: string): boolean {
  return getIsoWeekday(dateKey) === 7;
}

export function assertNotSunday(dateKey: string, context = "operation"): void {
  if (isSundayDateKey(dateKey)) {
    throw new Error(
      `Sunday is a dedicated rest day and is excluded from ${context}.`
    );
  }
}

export function filterMonToSatWeekdays(days: number[]): number[] {
  const seen = new Set<number>();
  for (const d of days) {
    if (d >= 1 && d <= 6) {
      seen.add(d);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

export function filterMonToSatDates(dateKeys: string[]): string[] {
  return dateKeys.filter((dk) => !isSundayDateKey(dk));
}

/**
 * Returns the Monday..Saturday date keys (6 days) for the week containing `dateKey`.
 * If `dateKey` is Sunday, returns the Mon..Sat of that same week just ended.
 */
export function getMonToSatWeekDates(dateKey: string): string[] {
  const isoDay = getIsoWeekday(dateKey); // 1..7
  const monday = addDaysToDateKey(dateKey, -(isoDay - 1));
  return Array.from({ length: 6 }, (_, i) => addDaysToDateKey(monday, i));
}

export function getMonthWorkingAndRestDates(monthKey: string): {
  allDates: string[];
  workingDates: string[];
  sundayDates: string[];
} {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) {
    throw new Error(`Invalid month key "${monthKey}". Expected YYYY-MM.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const allDates: string[] = [];
  const workingDates: string[] = [];
  const sundayDates: string[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dk = `${match[1]}-${match[2]}-${String(day).padStart(2, "0")}`;
    allDates.push(dk);
    if (isSundayDateKey(dk)) {
      sundayDates.push(dk);
    } else {
      workingDates.push(dk);
    }
  }

  return { allDates, workingDates, sundayDates };
}
