import type { ActivitySchedule } from "@/types/daybloom";
import { timeStringToMinutes } from "./timezone";

export interface ScheduleSlotInput {
  id: string;
  title: string;
  startTime: string | null;
  endTime: string | null;
  isMilestone?: boolean;
  allowOverlap?: boolean;
  repeatDays?: number[];
}

export interface OverlapPair {
  firstId: string;
  firstTitle: string;
  secondId: string;
  secondTitle: string;
  overlapMinutes: number;
  allowed: boolean;
}

export function calculateDurationMinutes(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
  isMilestone = false
): { durationMinutes: number; crossesMidnight: boolean } {
  if (isMilestone) {
    return { durationMinutes: 0, crossesMidnight: false };
  }
  const startMin = timeStringToMinutes(startTime);
  const endMin = timeStringToMinutes(endTime);
  if (startMin === null || endMin === null) {
    return { durationMinutes: 0, crossesMidnight: false };
  }
  if (startMin === endMin) {
    return { durationMinutes: 0, crossesMidnight: false };
  }
  if (endMin > startMin) {
    return { durationMinutes: endMin - startMin, crossesMidnight: false };
  }
  // e.g., 21:00 -> 00:00 (180 min) ends exactly at midnight (24:00)
  if (endMin === 0) {
    return { durationMinutes: 1440 - startMin, crossesMidnight: false };
  }
  // e.g., 22:30 -> 01:00 (150 min) crosses into next day
  return { durationMinutes: 1440 - startMin + endMin, crossesMidnight: true };
}

function getIntervalRange(slot: ScheduleSlotInput): [number, number] | null {
  const startMin = timeStringToMinutes(slot.startTime);
  const endMin = timeStringToMinutes(slot.endTime);
  if (startMin === null || endMin === null) return null;
  const { durationMinutes } = calculateDurationMinutes(
    slot.startTime,
    slot.endTime,
    Boolean(slot.isMilestone)
  );
  if (durationMinutes <= 0) return null;
  return [startMin, startMin + durationMinutes];
}

export function detectScheduleOverlaps(items: ScheduleSlotInput[]): OverlapPair[] {
  const overlaps: OverlapPair[] = [];
  const intervals = items
    .map((item) => ({ item, range: getIntervalRange(item) }))
    .filter(
      (entry): entry is { item: ScheduleSlotInput; range: [number, number] } =>
        entry.range !== null
    );

  for (let i = 0; i < intervals.length; i += 1) {
    for (let j = i + 1; j < intervals.length; j += 1) {
      const a = intervals[i];
      const b = intervals[j];

      // If repeatDays provided on both, only flag if they share at least one Mon-Sat weekday
      if (a.item.repeatDays && b.item.repeatDays) {
        const sharesDay = a.item.repeatDays.some((d) =>
          b.item.repeatDays?.includes(d)
        );
        if (!sharesDay) continue;
      }

      const start = Math.max(a.range[0], b.range[0]);
      const end = Math.min(a.range[1], b.range[1]);
      if (start < end) {
        overlaps.push({
          firstId: a.item.id,
          firstTitle: a.item.title,
          secondId: b.item.id,
          secondTitle: b.item.title,
          overlapMinutes: end - start,
          allowed: Boolean(a.item.allowOverlap || b.item.allowOverlap),
        });
      }
    }
  }

  return overlaps;
}

export type ActivityTimingState =
  | "upcoming"
  | "active"
  | "ended"
  | "overdue"
  | "milestone";

export function classifyActivityTiming(
  schedule: ActivitySchedule,
  todayDateKey: string,
  nowMinutes: number
): {
  state: ActivityTimingState;
  minutesUntilStart: number | null;
  minutesRemaining: number | null;
  hasEnded: boolean;
} {
  if (schedule.scheduled_date < todayDateKey) {
    return {
      state: schedule.status === "pending" ? "overdue" : "ended",
      minutesUntilStart: null,
      minutesRemaining: 0,
      hasEnded: true,
    };
  }

  if (schedule.scheduled_date > todayDateKey) {
    return {
      state: "upcoming",
      minutesUntilStart: null,
      minutesRemaining: null,
      hasEnded: false,
    };
  }

  // Same day (today)
  if (schedule.mode === "todo") {
    return {
      state: schedule.status === "pending" ? "active" : "ended",
      minutesUntilStart: 0,
      minutesRemaining: null,
      hasEnded: false,
    };
  }

  const startMin = timeStringToMinutes(schedule.start_time);
  if (startMin === null) {
    return {
      state: "active",
      minutesUntilStart: 0,
      minutesRemaining: null,
      hasEnded: false,
    };
  }

  const duration =
    schedule.duration_minutes > 0
      ? schedule.duration_minutes
      : calculateDurationMinutes(
          schedule.start_time,
          schedule.end_time,
          schedule.is_milestone
        ).durationMinutes;

  if (schedule.is_milestone || duration === 0) {
    // Special case: bedtime milestone at 00:00 (12:00 AM) represents end of day unless morning
    const effectiveMin =
      startMin === 0 && schedule.title_snapshot.toLowerCase().includes("sleep")
        ? 1440
        : startMin;

    if (nowMinutes < effectiveMin) {
      return {
        state: "upcoming",
        minutesUntilStart: effectiveMin - nowMinutes,
        minutesRemaining: 0,
        hasEnded: false,
      };
    }
    return {
      state: schedule.status === "pending" ? "overdue" : "milestone",
      minutesUntilStart: 0,
      minutesRemaining: 0,
      hasEnded: true,
    };
  }

  const endMin = startMin + duration;

  if (nowMinutes < startMin) {
    return {
      state: "upcoming",
      minutesUntilStart: startMin - nowMinutes,
      minutesRemaining: duration,
      hasEnded: false,
    };
  }

  if (nowMinutes >= startMin && nowMinutes < endMin) {
    return {
      state: "active",
      minutesUntilStart: 0,
      minutesRemaining: endMin - nowMinutes,
      hasEnded: false,
    };
  }

  return {
    state: schedule.status === "pending" ? "overdue" : "ended",
    minutesUntilStart: null,
    minutesRemaining: 0,
    hasEnded: true,
  };
}

export function findCurrentAndNextActivity(
  schedules: ActivitySchedule[],
  todayDateKey: string,
  nowMinutes: number
): {
  current: ActivitySchedule | null;
  next: ActivitySchedule | null;
  minutesUntilNext: number | null;
  overdueList: ActivitySchedule[];
} {
  const activeOrdered = [...schedules]
    .filter((s) => s.status !== "cancelled" && !s.is_excluded)
    .sort((a, b) => {
      const aMin = timeStringToMinutes(a.start_time) ?? 9999;
      const bMin = timeStringToMinutes(b.start_time) ?? 9999;
      if (aMin !== bMin) return aMin - bMin;
      return a.sort_order - b.sort_order;
    });

  let current: ActivitySchedule | null = null;
  let next: ActivitySchedule | null = null;
  let minutesUntilNext: number | null = null;
  const overdueList: ActivitySchedule[] = [];

  for (const item of activeOrdered) {
    const timing = classifyActivityTiming(item, todayDateKey, nowMinutes);
    if (timing.state === "active" && !current && item.mode === "timetable") {
      current = item;
    } else if (
      timing.state === "upcoming" &&
      item.status === "pending" &&
      timing.minutesUntilStart !== null
    ) {
      if (!next || timing.minutesUntilStart < (minutesUntilNext ?? Infinity)) {
        next = item;
        minutesUntilNext = timing.minutesUntilStart;
      }
    } else if (timing.state === "overdue") {
      overdueList.push(item);
    }
  }

  return { current, next, minutesUntilNext, overdueList };
}

export function formatDurationLabel(minutes: number): string {
  if (minutes <= 0) return "Milestone";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
