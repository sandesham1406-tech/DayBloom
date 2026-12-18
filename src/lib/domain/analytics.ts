import type {
  ActivitySchedule,
  DailyProductivitySnapshot,
  MissedActivityReason,
  PriorityWeights,
} from "@/types/daybloom";
import { calculateDailyProductivity, DEFAULT_PRIORITY_WEIGHTS } from "./scoring";
import {
  addDaysToDateKey,
  getIsoWeekday,
  getMonToSatWeekDates,
  getMonthWorkingAndRestDates,
  isSundayDateKey,
  WEEKDAY_FULL_LABELS,
  WEEKDAY_SHORT_LABELS,
} from "./sunday";
import { timeStringToMinutes } from "./timezone";

export interface CategoryStat {
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  plannedCount: number;
  completedCount: number;
  missedCount: number;
  partialCount: number;
  pendingCount: number;
  completionPct: number;
  totalScheduledMinutes: number;
}

export interface MissedReasonStat {
  reasonCategory: string;
  count: number;
  percentage: number;
}

export interface WeeklyDayPoint {
  dateKey: string;
  dayShort: string;
  dayFull: string;
  pct: number | null;
  hasData: boolean;
  pointColor: string;
  completedCount: number;
  missedCount: number;
  partialCount: number;
  pendingCount: number;
  plannedMinutes: number;
  actualMinutes: number;
  completedTitles: string[];
  missedDetails: Array<{
    title: string;
    category: string;
    reasonCategory: string;
    explanation: string;
  }>;
  dragCategories: Array<{
    categoryName: string;
    completionPct: number;
  }>;
}

export interface WeeklyReportQuestionAnswer {
  question: string;
  answer: string;
  evidence: string;
}

export interface WeeklyComparison {
  previousWeekStart: string;
  previousAveragePct: number | null;
  productivityDelta: number | null;
  completionRateDelta: number | null;
  missedTaskDelta: number | null;
  categoryChanges: Array<{
    categoryName: string;
    currentPct: number;
    previousPct: number | null;
    delta: number | null;
  }>;
  consistencyTrend: "improving" | "declining" | "steady" | "insufficient_data";
}

export interface WeeklyAnalyticsResult {
  weekStart: string;
  weekEnd: string;
  points: WeeklyDayPoint[];
  averagePct: number | null;
  bestDay: WeeklyDayPoint | null;
  lowestDay: WeeklyDayPoint | null;
  totalCompleted: number;
  totalMissed: number;
  totalPartial: number;
  totalPending: number;
  completionRate: number;
  plannedHours: number;
  actualHours: number;
  mostConsistentCategory: CategoryStat | null;
  leastConsistentCategory: CategoryStat | null;
  categoryStats: CategoryStat[];
  missedReasonStats: MissedReasonStat[];
  writtenReport: WeeklyReportQuestionAnswer[];
  comparison: WeeklyComparison;
}

export function getProductivityPointColor(pct: number | null): string {
  if (pct === null) return "#CBD5E1";
  if (pct >= 81) return "#4F9D69";
  if (pct >= 61) return "#5BA8D6";
  if (pct >= 41) return "#87CEEB";
  if (pct >= 21) return "#F6B6D2";
  return "#E97791";
}

export function getHeatmapTier(pct: number | null, isRestDay: boolean): {
  bg: string;
  label: string;
  tier: string;
} {
  if (isRestDay) {
    return { bg: "#E7DDF9", label: "REST DAY", tier: "rest" };
  }
  if (pct === null) {
    return { bg: "#F4F8FB", label: "No data", tier: "empty" };
  }
  if (pct <= 20) return { bg: "#FCE4EF", label: `${pct}%`, tier: "0-20" };
  if (pct <= 40) return { bg: "#F6B6D2", label: `${pct}%`, tier: "21-40" };
  if (pct <= 60) return { bg: "#D4EFFC", label: `${pct}%`, tier: "41-60" };
  if (pct <= 80) return { bg: "#87CEEB", label: `${pct}%`, tier: "61-80" };
  return { bg: "#6BC497", label: `${pct}%`, tier: "81-100" };
}

export function buildCategoryStats(schedules: ActivitySchedule[]): CategoryStat[] {
  const byCategory = new Map<string, CategoryStat>();

  for (const s of schedules) {
    if (s.status === "cancelled" || s.is_excluded || isSundayDateKey(s.scheduled_date)) {
      continue;
    }
    const key = s.category_name_snapshot || "Personal Tasks";
    const existing = byCategory.get(key) ?? {
      categoryName: key,
      categoryColor: s.category_color_snapshot || "#87CEEB",
      categoryIcon: s.category_icon_snapshot || "Sparkles",
      plannedCount: 0,
      completedCount: 0,
      missedCount: 0,
      partialCount: 0,
      pendingCount: 0,
      completionPct: 0,
      totalScheduledMinutes: 0,
    };

    existing.plannedCount += 1;
    existing.totalScheduledMinutes += s.duration_minutes || 0;
    if (s.status === "completed") existing.completedCount += 1;
    else if (s.status === "partially_completed") existing.partialCount += 1;
    else if (s.status === "missed") existing.missedCount += 1;
    else existing.pendingCount += 1;

    byCategory.set(key, existing);
  }

  const stats: CategoryStat[] = [];
  for (const stat of byCategory.values()) {
    const addressed = stat.completedCount + stat.partialCount + stat.missedCount;
    const denom = addressed > 0 ? addressed : stat.plannedCount;
    // Compute partial contributions from actual completion_pct when available
    const catSchedules = schedules.filter(
      (s) =>
        (s.category_name_snapshot || "Personal Tasks") === stat.categoryName &&
        s.status !== "cancelled" &&
        !s.is_excluded
    );
    let earned = 0;
    let total = 0;
    for (const s of catSchedules) {
      if (s.status === "completed") {
        earned += 1;
        total += 1;
      } else if (s.status === "partially_completed") {
        earned += Math.max(0, Math.min(100, s.completion?.completion_pct ?? 50)) / 100;
        total += 1;
      } else if (s.status === "missed") {
        total += 1;
      }
    }
    stat.completionPct =
      total > 0 ? Math.round((earned / total) * 1000) / 10 : denom > 0 ? 0 : 0;
    stats.push(stat);
  }

  return stats.sort((a, b) => b.plannedCount - a.plannedCount);
}

export function buildMissedReasonStats(
  reasons: MissedActivityReason[]
): MissedReasonStat[] {
  const valid = reasons.filter((r) => !isSundayDateKey(r.scheduled_date));
  const total = valid.length;
  if (total === 0) return [];

  const counts = new Map<string, number>();
  for (const r of valid) {
    counts.set(r.reason_category, (counts.get(r.reason_category) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([reasonCategory, count]) => ({
      reasonCategory,
      count,
      percentage: Math.round((count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count);
}

function groupSchedulesByDate(schedules: ActivitySchedule[]) {
  const map = new Map<string, ActivitySchedule[]>();
  for (const s of schedules) {
    if (isSundayDateKey(s.scheduled_date)) continue;
    const list = map.get(s.scheduled_date) ?? [];
    list.push(s);
    map.set(s.scheduled_date, list);
  }
  return map;
}

export interface BuildAnalyticsContext {
  todayDateKey: string;
  nowMinutes: number;
  timezone: string;
  usePriorityWeights?: boolean;
  priorityWeights?: PriorityWeights;
}

export function buildWeeklyAnalytics(
  anchorDateKey: string,
  allSchedules: ActivitySchedule[],
  allMissedReasons: MissedActivityReason[],
  ctx: BuildAnalyticsContext
): WeeklyAnalyticsResult {
  const weekDates = getMonToSatWeekDates(anchorDateKey);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[weekDates.length - 1];
  const prevWeekAnchor = addDaysToDateKey(weekStart, -7);
  const prevWeekDates = getMonToSatWeekDates(prevWeekAnchor);

  const byDate = groupSchedulesByDate(allSchedules);
  const reasonBySchedule = new Map<string, MissedActivityReason>();
  for (const r of allMissedReasons) {
    reasonBySchedule.set(r.schedule_id, r);
  }

  const weekSchedules = weekDates.flatMap((d) => byDate.get(d) ?? []);
  const weekReasons = allMissedReasons.filter((r) =>
    weekDates.includes(r.scheduled_date)
  );

  const points: WeeklyDayPoint[] = weekDates.map((dateKey) => {
    const daySchedules = (byDate.get(dateKey) ?? []).filter(
      (s) => s.status !== "cancelled" && !s.is_excluded
    );
    const iso = getIsoWeekday(dateKey);
    const snapshot: DailyProductivitySnapshot | null = calculateDailyProductivity({
      dateKey,
      schedules: daySchedules,
      todayDateKey: ctx.todayDateKey,
      nowMinutes: ctx.nowMinutes,
      timezone: ctx.timezone,
      usePriorityWeights: ctx.usePriorityWeights ?? false,
      priorityWeights: ctx.priorityWeights ?? DEFAULT_PRIORITY_WEIGHTS,
    });

    const hasAddressedOrEnded =
      daySchedules.some((s) => s.status !== "pending") ||
      (dateKey <= ctx.todayDateKey && (snapshot?.total_weight ?? 0) > 0);
    const pct =
      daySchedules.length > 0 && hasAddressedOrEnded && snapshot
        ? snapshot.current_pct
        : null;

    const completedTitles = daySchedules
      .filter((s) => s.status === "completed")
      .map((s) => s.title_snapshot);

    const missedDetails = daySchedules
      .filter((s) => s.status === "missed")
      .map((s) => {
        const reason = s.missed_reason ?? reasonBySchedule.get(s.id);
        return {
          title: s.title_snapshot,
          category: s.category_name_snapshot,
          reasonCategory: reason?.reason_category ?? "Unrecorded",
          explanation: reason?.written_explanation ?? "No explanation stored.",
        };
      });

    const dayCats = buildCategoryStats(daySchedules)
      .filter((c) => c.missedCount > 0 || c.completionPct < 100)
      .sort((a, b) => a.completionPct - b.completionPct)
      .slice(0, 3)
      .map((c) => ({
        categoryName: c.categoryName,
        completionPct: c.completionPct,
      }));

    return {
      dateKey,
      dayShort: WEEKDAY_SHORT_LABELS[iso] ?? dateKey,
      dayFull: WEEKDAY_FULL_LABELS[iso] ?? dateKey,
      pct,
      hasData: pct !== null,
      pointColor: getProductivityPointColor(pct),
      completedCount: snapshot?.completed_count ?? 0,
      missedCount: snapshot?.missed_count ?? 0,
      partialCount: snapshot?.partial_count ?? 0,
      pendingCount: snapshot?.pending_count ?? 0,
      plannedMinutes: snapshot?.planned_minutes ?? 0,
      actualMinutes: snapshot?.actual_minutes ?? 0,
      completedTitles,
      missedDetails,
      dragCategories: dayCats,
    };
  });

  const activePoints = points.filter((p) => p.pct !== null);
  const averagePct =
    activePoints.length > 0
      ? Math.round(
          (activePoints.reduce((acc, p) => acc + (p.pct ?? 0), 0) /
            activePoints.length) *
            10
        ) / 10
      : null;

  const sortedByPct = [...activePoints].sort(
    (a, b) => (b.pct ?? 0) - (a.pct ?? 0)
  );
  const bestDay = sortedByPct[0] ?? null;
  const lowestDay = sortedByPct[sortedByPct.length - 1] ?? null;

  const totalCompleted = points.reduce((a, p) => a + p.completedCount, 0);
  const totalMissed = points.reduce((a, p) => a + p.missedCount, 0);
  const totalPartial = points.reduce((a, p) => a + p.partialCount, 0);
  const totalPending = points.reduce((a, p) => a + p.pendingCount, 0);
  const addressedTotal = totalCompleted + totalMissed + totalPartial;
  const completionRate =
    addressedTotal > 0
      ? Math.round(
          ((totalCompleted + totalPartial * 0.5) / addressedTotal) * 1000
        ) / 10
      : 0;

  const plannedHours =
    Math.round((points.reduce((a, p) => a + p.plannedMinutes, 0) / 60) * 10) /
    10;
  const actualHours =
    Math.round((points.reduce((a, p) => a + p.actualMinutes, 0) / 60) * 10) /
    10;

  const categoryStats = buildCategoryStats(weekSchedules);
  const addressedCategories = categoryStats.filter(
    (c) => c.completedCount + c.missedCount + c.partialCount > 0
  );
  const sortedCats = [...addressedCategories].sort(
    (a, b) => b.completionPct - a.completionPct
  );
  const mostConsistentCategory = sortedCats[0] ?? null;
  const leastConsistentCategory = sortedCats[sortedCats.length - 1] ?? null;

  const missedReasonStats = buildMissedReasonStats(weekReasons);

  // Previous week comparison
  const prevPoints = prevWeekDates
    .map((dateKey) => {
      const ds = (byDate.get(dateKey) ?? []).filter(
        (s) => s.status !== "cancelled" && !s.is_excluded
      );
      if (ds.length === 0) return null;
      return calculateDailyProductivity({
        dateKey,
        schedules: ds,
        todayDateKey: ctx.todayDateKey,
        nowMinutes: ctx.nowMinutes,
        timezone: ctx.timezone,
        usePriorityWeights: ctx.usePriorityWeights ?? false,
        priorityWeights: ctx.priorityWeights ?? DEFAULT_PRIORITY_WEIGHTS,
      });
    })
    .filter((s): s is DailyProductivitySnapshot => s !== null && s.total_eligible_count > 0);

  const prevSchedules = prevWeekDates.flatMap((d) => byDate.get(d) ?? []);
  const prevCategoryStats = buildCategoryStats(prevSchedules);
  const prevAvg =
    prevPoints.length > 0
      ? Math.round(
          (prevPoints.reduce((a, p) => a + p.current_pct, 0) / prevPoints.length) *
            10
        ) / 10
      : null;
  const prevCompleted = prevPoints.reduce((a, p) => a + p.completed_count, 0);
  const prevMissed = prevPoints.reduce((a, p) => a + p.missed_count, 0);
  const prevPartial = prevPoints.reduce((a, p) => a + p.partial_count, 0);
  const prevAddressed = prevCompleted + prevMissed + prevPartial;
  const prevCompletionRate =
    prevAddressed > 0
      ? Math.round(((prevCompleted + prevPartial * 0.5) / prevAddressed) * 1000) /
        10
      : null;

  const productivityDelta =
    averagePct !== null && prevAvg !== null
      ? Math.round((averagePct - prevAvg) * 10) / 10
      : null;

  const consistencyTrend: WeeklyComparison["consistencyTrend"] =
    productivityDelta === null
      ? "insufficient_data"
      : productivityDelta >= 3
      ? "improving"
      : productivityDelta <= -3
      ? "declining"
      : "steady";

  const comparison: WeeklyComparison = {
    previousWeekStart: prevWeekDates[0],
    previousAveragePct: prevAvg,
    productivityDelta,
    completionRateDelta:
      prevCompletionRate !== null
        ? Math.round((completionRate - prevCompletionRate) * 10) / 10
        : null,
    missedTaskDelta: prevPoints.length > 0 ? totalMissed - prevMissed : null,
    categoryChanges: categoryStats.map((cat) => {
      const prevCat = prevCategoryStats.find(
        (p) => p.categoryName === cat.categoryName
      );
      return {
        categoryName: cat.categoryName,
        currentPct: cat.completionPct,
        previousPct: prevCat ? prevCat.completionPct : null,
        delta: prevCat
          ? Math.round((cat.completionPct - prevCat.completionPct) * 10) / 10
          : null,
      };
    }),
    consistencyTrend,
  };

  const writtenReport = generateWeeklyWrittenReport({
    points,
    weekSchedules,
    bestDay,
    lowestDay,
    categoryStats,
    mostConsistentCategory,
    leastConsistentCategory,
    missedReasonStats,
    comparison,
  });

  return {
    weekStart,
    weekEnd,
    points,
    averagePct,
    bestDay,
    lowestDay,
    totalCompleted,
    totalMissed,
    totalPartial,
    totalPending,
    completionRate,
    plannedHours,
    actualHours,
    mostConsistentCategory,
    leastConsistentCategory,
    categoryStats,
    missedReasonStats,
    writtenReport,
    comparison,
  };
}

function generateWeeklyWrittenReport(input: {
  points: WeeklyDayPoint[];
  weekSchedules: ActivitySchedule[];
  bestDay: WeeklyDayPoint | null;
  lowestDay: WeeklyDayPoint | null;
  categoryStats: CategoryStat[];
  mostConsistentCategory: CategoryStat | null;
  leastConsistentCategory: CategoryStat | null;
  missedReasonStats: MissedReasonStat[];
  comparison: WeeklyComparison;
}): WeeklyReportQuestionAnswer[] {
  const {
    points,
    weekSchedules,
    bestDay,
    lowestDay,
    categoryStats,
    mostConsistentCategory,
    leastConsistentCategory,
    missedReasonStats,
    comparison,
  } = input;

  // Group by activity title
  const byTitle = new Map<
    string,
    { completed: number; missed: number; total: number }
  >();
  let morningCompleted = 0;
  let morningTotal = 0;
  let eveningCompleted = 0;
  let eveningTotal = 0;
  let studyDone = 0;
  let studyTotal = 0;

  for (const s of weekSchedules) {
    if (s.status === "cancelled" || s.is_excluded || s.status === "pending") {
      continue;
    }
    const titleStats = byTitle.get(s.title_snapshot) ?? {
      completed: 0,
      missed: 0,
      total: 0,
    };
    titleStats.total += 1;
    if (s.status === "completed") titleStats.completed += 1;
    if (s.status === "missed") titleStats.missed += 1;
    byTitle.set(s.title_snapshot, titleStats);

    const startMin = timeStringToMinutes(s.start_time);
    if (startMin !== null) {
      if (startMin < 12 * 60) {
        morningTotal += 1;
        if (s.status === "completed") morningCompleted += 1;
      } else if (startMin >= 17 * 60) {
        eveningTotal += 1;
        if (s.status === "completed") eveningCompleted += 1;
      }
    }

    const catLower = s.category_name_snapshot.toLowerCase();
    if (
      catLower.includes("subject") ||
      catLower.includes("study") ||
      s.title_snapshot.toLowerCase().includes("study")
    ) {
      studyTotal += 1;
      if (s.status === "completed") studyDone += 1;
      else if (s.status === "partially_completed") studyDone += 0.5;
    }
  }

  const consistentActivities = Array.from(byTitle.entries())
    .filter(([, v]) => v.total >= 2 && v.completed / v.total >= 0.8)
    .sort((a, b) => b[1].completed - a[1].completed)
    .slice(0, 3);

  const repeatedlyMissed = Array.from(byTitle.entries())
    .filter(([, v]) => v.missed >= 2)
    .sort((a, b) => b[1].missed - a[1].missed)
    .slice(0, 3);

  const morningRate =
    morningTotal > 0 ? Math.round((morningCompleted / morningTotal) * 100) : null;
  const eveningRate =
    eveningTotal > 0 ? Math.round((eveningCompleted / eveningTotal) * 100) : null;

  const activeDots = points.filter((p) => p.pct !== null);
  let intraWeekDirection = "Not enough active days recorded yet to measure trend.";
  if (activeDots.length >= 2) {
    const first = activeDots[0].pct ?? 0;
    const last = activeDots[activeDots.length - 1].pct ?? 0;
    const diff = Math.round((last - first) * 10) / 10;
    intraWeekDirection =
      diff > 3
        ? `Productivity improved from ${first}% on ${activeDots[0].dayFull} to ${last}% on ${activeDots[activeDots.length - 1].dayFull} (+${diff} percentage points).`
        : diff < -3
        ? `Productivity dipped from ${first}% on ${activeDots[0].dayFull} to ${last}% on ${activeDots[activeDots.length - 1].dayFull} (${diff} percentage points).`
        : `Productivity stayed steady between ${first}% (${activeDots[0].dayFull}) and ${last}% (${activeDots[activeDots.length - 1].dayFull}).`;
  }

  const weakCategories = categoryStats
    .filter((c) => c.missedCount > 0 && c.completionPct < 75)
    .slice(0, 3);

  return [
    {
      question: "Which day was the most productive?",
      answer: bestDay
        ? `${bestDay.dayFull} (${bestDay.dateKey}) was your highest-performing day at ${bestDay.pct}%.`
        : "No scored working days recorded yet this week.",
      evidence: bestDay
        ? `${bestDay.completedCount} completed, ${bestDay.partialCount} partial, ${bestDay.missedCount} missed.`
        : "Complete or update tasks on Monday–Saturday to generate this metric.",
    },
    {
      question: "Which day was the least productive?",
      answer: lowestDay
        ? `${lowestDay.dayFull} (${lowestDay.dateKey}) had the lowest score at ${lowestDay.pct}%.`
        : "No scored working days recorded yet this week.",
      evidence: lowestDay
        ? `${lowestDay.missedCount} missed tasks; drag categories: ${
            lowestDay.dragCategories.map((c) => `${c.categoryName} (${c.completionPct}%)`).join(", ") || "None"
          }.`
        : "Awaiting recorded task statuses.",
    },
    {
      question: "Which activities were completed consistently?",
      answer:
        consistentActivities.length > 0
          ? consistentActivities
              .map(([t, v]) => `${t} (${v.completed}/${v.total})`)
              .join(", ")
          : "No activity reached 80%+ completion across at least 2 occurrences yet.",
      evidence: `Evaluated across ${byTitle.size} distinct scheduled activities.`,
    },
    {
      question: "Which activities were repeatedly missed?",
      answer:
        repeatedlyMissed.length > 0
          ? repeatedlyMissed.map(([t, v]) => `${t} (missed ${v.missed}x)`).join(", ")
          : "No activity was missed multiple times this week.",
      evidence: `Based on ${missedReasonStats.reduce((a, r) => a + r.count, 0)} logged missed entries.`,
    },
    {
      question: "Which categories need improvement?",
      answer:
        weakCategories.length > 0
          ? weakCategories
              .map((c) => `${c.categoryName} (${c.completionPct}%)`)
              .join(", ")
          : leastConsistentCategory
          ? `Lowest category currently is ${leastConsistentCategory.categoryName} at ${leastConsistentCategory.completionPct}%.`
          : "All tracked categories are currently on track.",
      evidence: mostConsistentCategory
        ? `Strongest category: ${mostConsistentCategory.categoryName} (${mostConsistentCategory.completionPct}%).`
        : "No category completions logged yet.",
    },
    {
      question: "What were the most common reasons for missed activities?",
      answer:
        missedReasonStats.length > 0
          ? missedReasonStats
              .slice(0, 3)
              .map((r) => `${r.reasonCategory} (${r.percentage}% · ${r.count})`)
              .join(", ")
          : "No missed-task reasons recorded this week.",
      evidence: "Calculated directly from mandatory missed-activity reason records.",
    },
    {
      question: "Were morning activities completed more consistently than evening activities?",
      answer:
        morningRate !== null && eveningRate !== null
          ? morningRate > eveningRate
            ? `Yes — morning activities (before 12 PM) were completed at ${morningRate}% vs ${eveningRate}% for evening activities (5 PM+).`
            : eveningRate > morningRate
            ? `Evening activities (5 PM+) were completed more consistently (${eveningRate}%) than morning activities (${morningRate}%).`
            : `Morning and evening completion rates were equal at ${morningRate}%.`
          : "Insufficient morning and evening completion records to compare.",
      evidence: `Morning: ${morningCompleted}/${morningTotal}, Evening: ${eveningCompleted}/${eveningTotal}.`,
    },
    {
      question: "Was study time maintained?",
      answer:
        studyTotal > 0
          ? `Study-related blocks achieved ${Math.round((studyDone / studyTotal) * 100)}% completion (${studyDone} of ${studyTotal} blocks).`
          : "No study blocks have been completed or marked missed this week yet.",
      evidence: `Includes Subject 1, Subject 2, Study, and study-tagged blocks.`,
    },
    {
      question: "Did productivity improve or decline during the week?",
      answer: intraWeekDirection,
      evidence:
        comparison.productivityDelta !== null
          ? `Week-over-week change vs previous week: ${
              comparison.productivityDelta >= 0 ? "+" : ""
            }${comparison.productivityDelta} percentage points.`
          : "Previous week has no historical data yet for comparison.",
    },
    {
      question: "What changes could improve next week's performance?",
      answer:
        repeatedlyMissed.length > 0
          ? `Consider adjusting timing or adding a 15-minute buffer before ${repeatedlyMissed[0][0]}, and addressing the top blocker (${
              missedReasonStats[0]?.reasonCategory ?? "scheduling friction"
            }).`
          : lowestDay
          ? `Protect energy on ${lowestDay.dayFull}s by splitting heavier blocks or shifting one optional task.`
          : "Keep your current Monday–Saturday cadence and protect your Sunday rest day.",
      evidence: "Recommendation grounded strictly in recorded missed patterns and daily scores.",
    },
  ];
}

export interface MonthlyDayPoint {
  dateKey: string;
  dayNumber: number;
  label: string;
  pct: number | null;
  statusSummary: string;
  completedCount: number;
  missedCount: number;
  partialCount: number;
}

export interface MonthlyHeatmapCell {
  dateKey: string;
  dayNumber: number;
  isoWeekday: number; // 1..7
  isRestDay: boolean;
  pct: number | null;
  bg: string;
  label: string;
  tier: string;
}

export interface MonthlyAnalyticsResult {
  monthKey: string;
  averagePct: number | null;
  bestDay: MonthlyDayPoint | null;
  lowestDay: MonthlyDayPoint | null;
  mostProductiveWeek: { weekStart: string; averagePct: number } | null;
  totalCompleted: number;
  totalMissed: number;
  totalPartial: number;
  completionRate: number;
  studyHours: number;
  exerciseHours: number;
  categoryStats: CategoryStat[];
  missedReasonStats: MissedReasonStat[];
  chartPoints: MonthlyDayPoint[];
  heatmapCells: MonthlyHeatmapCell[];
  writtenReport: Array<{ title: string; detail: string }>;
  previousMonthDelta: number | null;
}

export function buildMonthlyAnalytics(
  monthKey: string,
  allSchedules: ActivitySchedule[],
  allMissedReasons: MissedActivityReason[],
  ctx: BuildAnalyticsContext
): MonthlyAnalyticsResult {
  const { allDates, workingDates } = getMonthWorkingAndRestDates(monthKey);
  const byDate = groupSchedulesByDate(allSchedules);

  const monthSchedules = workingDates.flatMap((d) => byDate.get(d) ?? []);
  const monthReasons = allMissedReasons.filter((r) =>
    workingDates.includes(r.scheduled_date)
  );

  const chartPoints: MonthlyDayPoint[] = workingDates.map((dateKey) => {
    const ds = (byDate.get(dateKey) ?? []).filter(
      (s) => s.status !== "cancelled" && !s.is_excluded
    );
    const snap = calculateDailyProductivity({
      dateKey,
      schedules: ds,
      todayDateKey: ctx.todayDateKey,
      nowMinutes: ctx.nowMinutes,
      timezone: ctx.timezone,
      usePriorityWeights: ctx.usePriorityWeights ?? false,
      priorityWeights: ctx.priorityWeights ?? DEFAULT_PRIORITY_WEIGHTS,
    });
    const hasActive =
      ds.length > 0 &&
      (ds.some((s) => s.status !== "pending") || dateKey <= ctx.todayDateKey);
    const pct = hasActive && snap ? snap.current_pct : null;
    const dayNum = Number(dateKey.slice(-2));
    return {
      dateKey,
      dayNumber: dayNum,
      label: dateKey.slice(5),
      pct,
      statusSummary:
        pct === null
          ? "No recorded activity"
          : `${snap?.completed_count ?? 0} done, ${snap?.partial_count ?? 0} partial, ${snap?.missed_count ?? 0} missed`,
      completedCount: snap?.completed_count ?? 0,
      missedCount: snap?.missed_count ?? 0,
      partialCount: snap?.partial_count ?? 0,
    };
  });

  const pointByDate = new Map(chartPoints.map((p) => [p.dateKey, p]));

  const heatmapCells: MonthlyHeatmapCell[] = allDates.map((dateKey) => {
    const isRest = isSundayDateKey(dateKey);
    const point = pointByDate.get(dateKey);
    const tier = getHeatmapTier(point?.pct ?? null, isRest);
    return {
      dateKey,
      dayNumber: Number(dateKey.slice(-2)),
      isoWeekday: getIsoWeekday(dateKey),
      isRestDay: isRest,
      pct: isRest ? null : point?.pct ?? null,
      bg: tier.bg,
      label: tier.label,
      tier: tier.tier,
    };
  });

  const activeDays = chartPoints.filter((p) => p.pct !== null);
  const averagePct =
    activeDays.length > 0
      ? Math.round(
          (activeDays.reduce((a, p) => a + (p.pct ?? 0), 0) / activeDays.length) *
            10
        ) / 10
      : null;

  const sorted = [...activeDays].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
  const bestDay = sorted[0] ?? null;
  const lowestDay = sorted[sorted.length - 1] ?? null;

  // Group active days into Mon-Sat weeks
  const weekBuckets = new Map<string, number[]>();
  for (const p of activeDays) {
    const weekStart = getMonToSatWeekDates(p.dateKey)[0];
    const arr = weekBuckets.get(weekStart) ?? [];
    arr.push(p.pct ?? 0);
    weekBuckets.set(weekStart, arr);
  }
  let mostProductiveWeek: { weekStart: string; averagePct: number } | null = null;
  for (const [weekStart, vals] of weekBuckets.entries()) {
    const avg = Math.round((vals.reduce((a, v) => a + v, 0) / vals.length) * 10) / 10;
    if (!mostProductiveWeek || avg > mostProductiveWeek.averagePct) {
      mostProductiveWeek = { weekStart, averagePct: avg };
    }
  }

  const totalCompleted = chartPoints.reduce((a, p) => a + p.completedCount, 0);
  const totalMissed = chartPoints.reduce((a, p) => a + p.missedCount, 0);
  const totalPartial = chartPoints.reduce((a, p) => a + p.partialCount, 0);
  const addressed = totalCompleted + totalMissed + totalPartial;
  const completionRate =
    addressed > 0
      ? Math.round(((totalCompleted + totalPartial * 0.5) / addressed) * 1000) /
        10
      : 0;

  let studyMinutes = 0;
  let exerciseMinutes = 0;
  for (const s of monthSchedules) {
    if (s.status !== "completed" && s.status !== "partially_completed") continue;
    const factor =
      s.status === "completed"
        ? 1
        : Math.max(0, Math.min(100, s.completion?.completion_pct ?? 50)) / 100;
    const mins = (s.completion?.actual_duration_minutes ?? s.duration_minutes) * factor;
    const catLower = s.category_name_snapshot.toLowerCase();
    const titleLower = s.title_snapshot.toLowerCase();
    if (
      catLower.includes("subject") ||
      catLower.includes("study") ||
      titleLower.includes("study")
    ) {
      studyMinutes += mins;
    }
    if (
      catLower.includes("health") ||
      catLower.includes("fitness") ||
      titleLower.includes("walk")
    ) {
      exerciseMinutes += mins;
    }
  }

  const categoryStats = buildCategoryStats(monthSchedules);
  const missedReasonStats = buildMissedReasonStats(monthReasons);

  // Previous month delta
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const prevYear = m === 1 ? y - 1 : y;
  const prevMonth = m === 1 ? 12 : m - 1;
  const prevKey = `${prevYear}-${String(prevMonth).padStart(2, "0")}`;
  const prevWorking = getMonthWorkingAndRestDates(prevKey).workingDates;
  const prevDayScores = prevWorking
    .map((dk) => {
      const ds = (byDate.get(dk) ?? []).filter(
        (s) => s.status !== "cancelled" && !s.is_excluded
      );
      if (ds.length === 0) return null;
      return calculateDailyProductivity({
        dateKey: dk,
        schedules: ds,
        todayDateKey: ctx.todayDateKey,
        nowMinutes: ctx.nowMinutes,
        timezone: ctx.timezone,
        usePriorityWeights: ctx.usePriorityWeights ?? false,
        priorityWeights: ctx.priorityWeights ?? DEFAULT_PRIORITY_WEIGHTS,
      });
    })
    .filter((s): s is DailyProductivitySnapshot => s !== null && s.total_eligible_count > 0);

  const prevAvg =
    prevDayScores.length > 0
      ? Math.round(
          (prevDayScores.reduce((a, p) => a + p.current_pct, 0) /
            prevDayScores.length) *
            10
        ) / 10
      : null;
  const previousMonthDelta =
    averagePct !== null && prevAvg !== null
      ? Math.round((averagePct - prevAvg) * 10) / 10
      : null;

  const subject1 = categoryStats.find((c) =>
    c.categoryName.toLowerCase().includes("subject 1")
  );
  const subject2 = categoryStats.find((c) =>
    c.categoryName.toLowerCase().includes("subject 2")
  );

  const writtenReport = [
    {
      title: "Overall Consistency",
      detail:
        averagePct !== null
          ? `Recorded ${activeDays.length} active working days with a ${averagePct}% average productivity and ${completionRate}% task completion rate.`
          : "No active working-day records logged in this month yet.",
    },
    {
      title: "Productivity Trends",
      detail: mostProductiveWeek
        ? `Best week began ${mostProductiveWeek.weekStart} (${mostProductiveWeek.averagePct}% average).`
        : "Weekly trend will appear once working days are tracked.",
    },
    {
      title: "Weekly Comparisons",
      detail:
        weekBuckets.size > 1
          ? Array.from(weekBuckets.entries())
              .map(
                ([ws, vals]) =>
                  `Week of ${ws}: ${Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10}%`
              )
              .join(" · ")
          : "Need at least two tracked weeks to compare intra-month pacing.",
    },
    {
      title: "Frequently Missed Activities",
      detail:
        totalMissed > 0
          ? `${totalMissed} missed activities logged across the month.`
          : "Zero missed activities recorded so far this month.",
    },
    {
      title: "Most Reliable Routine Blocks",
      detail:
        categoryStats.length > 0
          ? [...categoryStats]
              .sort((a, b) => b.completionPct - a.completionPct)
              .slice(0, 2)
              .map((c) => `${c.categoryName} (${c.completionPct}%)`)
              .join(" and ")
          : "Awaiting routine completion logs.",
    },
    {
      title: "Reasons Behind Missed Activities",
      detail:
        missedReasonStats.length > 0
          ? missedReasonStats
              .slice(0, 3)
              .map((r) => `${r.reasonCategory} (${r.percentage}%)`)
              .join(", ")
          : "No missed reasons logged.",
    },
    {
      title: "Subject-Wise Study Consistency",
      detail:
        subject1 || subject2
          ? [
              subject1 ? `Subject 1: ${subject1.completionPct}%` : null,
              subject2 ? `Subject 2: ${subject2.completionPct}%` : null,
            ]
              .filter(Boolean)
              .join(" · ")
          : "No Subject 1 or Subject 2 study blocks recorded this month.",
    },
    {
      title: "Morning vs Evening Performance",
      detail: (() => {
        let mDone = 0;
        let mTot = 0;
        let eDone = 0;
        let eTot = 0;
        for (const s of monthSchedules) {
          if (s.status === "pending" || s.status === "cancelled" || s.is_excluded) continue;
          const mins = timeStringToMinutes(s.start_time);
          if (mins === null) continue;
          if (mins < 720) {
            mTot += 1;
            if (s.status === "completed") mDone += 1;
          } else if (mins >= 1020) {
            eTot += 1;
            if (s.status === "completed") eDone += 1;
          }
        }
        if (mTot === 0 && eTot === 0) return "Not enough timed records yet.";
        return `Morning (<12 PM): ${mTot > 0 ? Math.round((mDone / mTot) * 100) : 0}% (${mDone}/${mTot}) · Evening (5 PM+): ${eTot > 0 ? Math.round((eDone / eTot) * 100) : 0}% (${eDone}/${eTot}).`;
      })(),
    },
    {
      title: "Month-over-Month Improvement",
      detail:
        previousMonthDelta !== null
          ? `${previousMonthDelta >= 0 ? "+" : ""}${previousMonthDelta} percentage points compared to ${prevKey}.`
          : `No historical records found for ${prevKey} to compare.`,
    },
  ];

  return {
    monthKey,
    averagePct,
    bestDay,
    lowestDay,
    mostProductiveWeek,
    totalCompleted,
    totalMissed,
    totalPartial,
    completionRate,
    studyHours: Math.round((studyMinutes / 60) * 10) / 10,
    exerciseHours: Math.round((exerciseMinutes / 60) * 10) / 10,
    categoryStats,
    missedReasonStats,
    chartPoints,
    heatmapCells,
    writtenReport,
    previousMonthDelta,
  };
}

export interface SmartInsight {
  id: string;
  tone: "positive" | "gentle" | "suggestion";
  title: string;
  message: string;
  evidence: string;
}

export function generateRuleBasedInsights(input: {
  weekly: WeeklyAnalyticsResult;
  schedules: ActivitySchedule[];
}): SmartInsight[] {
  const { weekly, schedules } = input;
  const insights: SmartInsight[] = [];

  // Morning walk or top habit insight
  const walkItems = schedules.filter(
    (s) =>
      s.title_snapshot.toLowerCase().includes("walk") &&
      s.status !== "pending" &&
      s.status !== "cancelled"
  );
  if (walkItems.length > 0) {
    const done = walkItems.filter((w) => w.status === "completed").length;
    insights.push({
      id: "walk-consistency",
      tone: done >= Math.ceil(walkItems.length * 0.7) ? "positive" : "gentle",
      title: "Morning Walk Rhythm",
      message: `You completed your morning walk on ${done} out of ${walkItems.length} tracked working days.`,
      evidence: `Observed across ${walkItems.length} scheduled walk sessions.`,
    });
  }

  // Morning vs evening study comparison
  const studyItems = schedules.filter(
    (s) =>
      (s.category_name_snapshot.toLowerCase().includes("study") ||
        s.category_name_snapshot.toLowerCase().includes("subject") ||
        s.title_snapshot.toLowerCase().includes("study")) &&
      s.status !== "pending" &&
      s.status !== "cancelled"
  );
  const morningStudy = studyItems.filter(
    (s) => (timeStringToMinutes(s.start_time) ?? 9999) < 720
  );
  const eveningStudy = studyItems.filter(
    (s) => (timeStringToMinutes(s.start_time) ?? 0) >= 1020
  );
  if (morningStudy.length > 0 && eveningStudy.length > 0) {
    const mRate =
      morningStudy.filter((s) => s.status === "completed").length /
      morningStudy.length;
    const eRate =
      eveningStudy.filter((s) => s.status === "completed").length /
      eveningStudy.length;
    if (eRate < mRate) {
      insights.push({
        id: "evening-study-dip",
        tone: "gentle",
        title: "Evening Energy Awareness",
        message:
          "Your evening study block has a lower completion rate than your morning study block.",
        evidence: `Morning study ${Math.round(mRate * 100)}% vs evening study ${Math.round(eRate * 100)}%.`,
      });
    }
  }

  // Repeatedly missed activity
  const missedCounts = new Map<string, number>();
  for (const s of schedules) {
    if (s.status === "missed") {
      missedCounts.set(
        s.title_snapshot,
        (missedCounts.get(s.title_snapshot) ?? 0) + 1
      );
    }
  }
  const topMissed = Array.from(missedCounts.entries()).sort(
    (a, b) => b[1] - a[1]
  )[0];
  if (topMissed && topMissed[1] >= 2) {
    insights.push({
      id: "repeated-missed",
      tone: "suggestion",
      title: `Check-in on ${topMissed[0]}`,
      message: `You missed ${topMissed[0]} ${topMissed[1]} times recently. Consider shifting its time window or breaking it into a smaller first step.`,
      evidence: `Top missed reason: ${weekly.missedReasonStats[0]?.reasonCategory ?? "Recorded reasons"}.`,
    });
  }

  // Week-over-week growth
  if (weekly.comparison.productivityDelta !== null) {
    const delta = weekly.comparison.productivityDelta;
    insights.push({
      id: "wow-delta",
      tone: delta >= 0 ? "positive" : "gentle",
      title: delta >= 0 ? "Weekly Momentum" : "Gentle Pacing Note",
      message:
        delta >= 0
          ? `Your weekly productivity increased by ${delta} percentage points compared with last week.`
          : `Your weekly productivity shifted by ${delta} percentage points compared with last week — small adjustments tomorrow can bring it right back up.`,
      evidence: `Current week ${weekly.averagePct ?? 0}% vs previous week ${weekly.comparison.previousAveragePct ?? 0}%.`,
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: "getting-started",
      tone: "positive",
      title: "Building Your Baseline",
      message:
        "Complete or log a few activities across Monday–Saturday and DayBloom will surface supportive, data-backed patterns here.",
      evidence: "Insights are calculated strictly from your real recorded sessions.",
    });
  }

  return insights;
}

export interface YearlyMonthPoint {
  monthKey: string;
  monthLabel: string;
  averagePct: number | null;
  completedCount: number;
  missedCount: number;
  partialCount: number;
  studyHours: number;
  exerciseHours: number;
}

export interface YearlyAnalyticsResult {
  year: string;
  averagePct: number | null;
  bestMonth: YearlyMonthPoint | null;
  lowestMonth: YearlyMonthPoint | null;
  totalCompleted: number;
  totalMissed: number;
  totalPartial: number;
  totalStudyHours: number;
  totalExerciseHours: number;
  months: YearlyMonthPoint[];
  categoryStats: CategoryStat[];
  missedReasonStats: MissedReasonStat[];
}

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function buildYearlyAnalytics(
  year: string,
  allSchedules: ActivitySchedule[],
  allMissedReasons: MissedActivityReason[],
  ctx: BuildAnalyticsContext
): YearlyAnalyticsResult {
  const yearSchedules = allSchedules.filter(
    (s) => s.scheduled_date.startsWith(`${year}-`) && !isSundayDateKey(s.scheduled_date)
  );
  const yearReasons = allMissedReasons.filter(
    (r) => r.scheduled_date.startsWith(`${year}-`) && !isSundayDateKey(r.scheduled_date)
  );

  const months: YearlyMonthPoint[] = MONTH_SHORT_NAMES.map((label, idx) => {
    const mk = `${year}-${String(idx + 1).padStart(2, "0")}`;
    const mData = buildMonthlyAnalytics(mk, yearSchedules, yearReasons, ctx);
    return {
      monthKey: mk,
      monthLabel: label,
      averagePct: mData.averagePct,
      completedCount: mData.totalCompleted,
      missedCount: mData.totalMissed,
      partialCount: mData.totalPartial,
      studyHours: mData.studyHours,
      exerciseHours: mData.exerciseHours,
    };
  });

  const activeMonths = months.filter((m) => m.averagePct !== null);
  const averagePct =
    activeMonths.length > 0
      ? Math.round(
          (activeMonths.reduce((a, m) => a + (m.averagePct ?? 0), 0) /
            activeMonths.length) *
            10
        ) / 10
      : null;

  const sorted = [...activeMonths].sort(
    (a, b) => (b.averagePct ?? 0) - (a.averagePct ?? 0)
  );

  return {
    year,
    averagePct,
    bestMonth: sorted[0] ?? null,
    lowestMonth: sorted[sorted.length - 1] ?? null,
    totalCompleted: months.reduce((a, m) => a + m.completedCount, 0),
    totalMissed: months.reduce((a, m) => a + m.missedCount, 0),
    totalPartial: months.reduce((a, m) => a + m.partialCount, 0),
    totalStudyHours:
      Math.round(months.reduce((a, m) => a + m.studyHours, 0) * 10) / 10,
    totalExerciseHours:
      Math.round(months.reduce((a, m) => a + m.exerciseHours, 0) * 10) / 10,
    months,
    categoryStats: buildCategoryStats(yearSchedules),
    missedReasonStats: buildMissedReasonStats(yearReasons),
  };
}
