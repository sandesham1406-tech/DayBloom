import type {
  ActivitySchedule,
  DailyProductivitySnapshot,
  PriorityLevel,
  PriorityWeights,
} from "@/types/daybloom";
import { classifyActivityTiming } from "./schedule";
import { isSundayDateKey } from "./sunday";

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

function getWeight(
  priority: PriorityLevel,
  usePriorityWeights: boolean,
  weights: PriorityWeights
): number {
  if (!usePriorityWeights) return 1;
  return weights[priority] ?? 1;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export interface CalculateDailyProductivityInput {
  dateKey: string;
  schedules: ActivitySchedule[];
  todayDateKey: string;
  nowMinutes: number;
  timezone: string;
  usePriorityWeights?: boolean;
  priorityWeights?: PriorityWeights;
}

/**
 * Computes transparent daily productivity for Monday-Saturday.
 * Returns null on Sunday (rest day has no score or obligation).
 */
export function calculateDailyProductivity(
  input: CalculateDailyProductivityInput
): DailyProductivitySnapshot | null {
  const {
    dateKey,
    schedules,
    todayDateKey,
    nowMinutes,
    timezone,
    usePriorityWeights = false,
    priorityWeights = DEFAULT_PRIORITY_WEIGHTS,
  } = input;

  if (isSundayDateKey(dateKey)) {
    return null;
  }

  // Exclude cancelled and explicitly excluded optional activities
  const eligible = schedules.filter(
    (s) => s.status !== "cancelled" && !s.is_excluded
  );

  let completedCount = 0;
  let partialCount = 0;
  let missedCount = 0;
  let pendingCount = 0;
  let plannedMinutes = 0;
  let actualMinutes = 0;

  let currentEarnedWeight = 0;
  let currentTotalWeight = 0;
  let finalEarnedWeight = 0;
  let finalTotalWeight = 0;

  for (const item of eligible) {
    const weight = getWeight(item.priority, usePriorityWeights, priorityWeights);
    plannedMinutes += item.duration_minutes || 0;
    if (item.completion?.actual_duration_minutes) {
      actualMinutes += item.completion.actual_duration_minutes;
    } else if (item.status === "completed") {
      actualMinutes += item.duration_minutes || 0;
    }

    const timing = classifyActivityTiming(item, todayDateKey, nowMinutes);
    const isPastDay = dateKey < todayDateKey;
    const isAddressed = item.status !== "pending";

    if (item.status === "completed") {
      completedCount += 1;
      currentEarnedWeight += weight;
      currentTotalWeight += weight;
      finalEarnedWeight += weight;
      finalTotalWeight += weight;
    } else if (item.status === "partially_completed") {
      partialCount += 1;
      const pct = Math.max(
        0,
        Math.min(100, Number(item.completion?.completion_pct ?? 50))
      );
      const earned = weight * (pct / 100);
      currentEarnedWeight += earned;
      currentTotalWeight += weight;
      finalEarnedWeight += earned;
      finalTotalWeight += weight;
    } else if (item.status === "missed") {
      missedCount += 1;
      currentTotalWeight += weight;
      finalTotalWeight += weight;
    } else {
      // Pending: never count upcoming future tasks against current progress
      pendingCount += 1;
      if (isPastDay || timing.hasEnded || isAddressed) {
        currentTotalWeight += weight;
      }
      if (isPastDay || timing.hasEnded || item.mode === "todo") {
        finalTotalWeight += weight;
      }
    }
  }

  const currentPct =
    currentTotalWeight > 0
      ? roundOneDecimal((currentEarnedWeight / currentTotalWeight) * 100)
      : 0;

  const finalDenom =
    eligible.length > 0
      ? eligible.reduce(
          (acc, s) =>
            acc + getWeight(s.priority, usePriorityWeights, priorityWeights),
          0
        )
      : 0;

  const finalPct =
    finalDenom > 0
      ? roundOneDecimal((finalEarnedWeight / finalDenom) * 100)
      : 0;

  return {
    productivity_date: dateKey,
    current_pct: currentPct,
    final_pct: dateKey < todayDateKey ? finalPct : currentPct,
    completed_count: completedCount,
    partial_count: partialCount,
    missed_count: missedCount,
    pending_count: pendingCount,
    total_eligible_count: eligible.length,
    earned_weight: roundOneDecimal(currentEarnedWeight),
    total_weight: roundOneDecimal(finalTotalWeight || currentTotalWeight),
    planned_minutes: plannedMinutes,
    actual_minutes: actualMinutes,
    timezone,
  };
}
