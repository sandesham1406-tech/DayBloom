import type { ActivitySchedule } from "@/types/daybloom";
import { addDaysToDateKey } from "./sunday";
import { timeStringToMinutes } from "./timezone";

export const TASK_UPDATE_BUFFER_MINUTES = 30;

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

export interface TaskLockStatus {
  isLocked: boolean;
  canInteract: boolean;
  reason:
    | "confirmed"
    | "not_started_yet"
    | "buffer_expired"
    | "unlocked";
  unlocksAtMinutes: number | null;
  locksAtMinutes: number | null;
  minutesLeftInWindow: number | null;
  shouldAutoMarkMissed: boolean;
}

export function getTaskLockStatus(
  schedule: ActivitySchedule,
  todayDateKey: string,
  nowMinutes: number
): TaskLockStatus {
  if (schedule.status !== "pending") {
    return {
      isLocked: true,
      canInteract: false,
      reason: "confirmed",
      unlocksAtMinutes: null,
      locksAtMinutes: null,
      minutesLeftInWindow: null,
      shouldAutoMarkMissed: false,
    };
  }

  if (schedule.scheduled_date > todayDateKey) {
    return {
      isLocked: true,
      canInteract: false,
      reason: "not_started_yet",
      unlocksAtMinutes: timeStringToMinutes(schedule.start_time),
      locksAtMinutes: null,
      minutesLeftInWindow: null,
      shouldAutoMarkMissed: false,
    };
  }

  const startMin = timeStringToMinutes(schedule.start_time);
  if (schedule.mode === "todo" || startMin === null) {
    if (schedule.scheduled_date < todayDateKey) {
      return {
        isLocked: true,
        canInteract: false,
        reason: "buffer_expired",
        unlocksAtMinutes: null,
        locksAtMinutes: null,
        minutesLeftInWindow: 0,
        shouldAutoMarkMissed: true,
      };
    }
    return {
      isLocked: false,
      canInteract: true,
      reason: "unlocked",
      unlocksAtMinutes: null,
      locksAtMinutes: 1439,
      minutesLeftInWindow: 1439 - nowMinutes,
      shouldAutoMarkMissed: false,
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

  const isSleepMilestone =
    startMin === 0 && schedule.title_snapshot.toLowerCase().includes("sleep");
  const effectiveStart = isSleepMilestone ? 1440 : startMin;
  const effectiveEnd =
    schedule.is_milestone || duration === 0
      ? effectiveStart
      : effectiveStart + duration;
  const lockAfter = effectiveEnd + TASK_UPDATE_BUFFER_MINUTES;

  // Handle yesterday's late-night block whose 30-min buffer spills past midnight
  if (schedule.scheduled_date < todayDateKey) {
    const yesterdayKey = addDaysToDateKey(todayDateKey, -1);
    if (
      schedule.scheduled_date === yesterdayKey &&
      lockAfter > 1440 &&
      nowMinutes <= lockAfter - 1440
    ) {
      const remaining = lockAfter - 1440 - nowMinutes;
      return {
        isLocked: false,
        canInteract: true,
        reason: "unlocked",
        unlocksAtMinutes: effectiveStart,
        locksAtMinutes: lockAfter - 1440,
        minutesLeftInWindow: remaining,
        shouldAutoMarkMissed: false,
      };
    }
    return {
      isLocked: true,
      canInteract: false,
      reason: "buffer_expired",
      unlocksAtMinutes: effectiveStart,
      locksAtMinutes: lockAfter,
      minutesLeftInWindow: 0,
      shouldAutoMarkMissed: true,
    };
  }

  // Same day (today)
  if (nowMinutes < effectiveStart) {
    return {
      isLocked: true,
      canInteract: false,
      reason: "not_started_yet",
      unlocksAtMinutes: effectiveStart,
      locksAtMinutes: lockAfter,
      minutesLeftInWindow: null,
      shouldAutoMarkMissed: false,
    };
  }

  if (nowMinutes <= lockAfter) {
    return {
      isLocked: false,
      canInteract: true,
      reason: "unlocked",
      unlocksAtMinutes: effectiveStart,
      locksAtMinutes: lockAfter,
      minutesLeftInWindow: lockAfter - nowMinutes,
      shouldAutoMarkMissed: false,
    };
  }

  return {
    isLocked: true,
    canInteract: false,
    reason: "buffer_expired",
    unlocksAtMinutes: effectiveStart,
    locksAtMinutes: lockAfter,
    minutesLeftInWindow: 0,
    shouldAutoMarkMissed: true,
  };
}

