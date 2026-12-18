"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { buildWeeklyAnalytics } from "@/lib/domain/analytics";
import { DEFAULT_PRIORITY_WEIGHTS } from "@/lib/domain/scoring";
import { addDaysToDateKey, getMonToSatWeekDates } from "@/lib/domain/sunday";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { WeeklyProductivityChart } from "@/components/analytics/WeeklyProductivityChart";
import { Button, Card } from "@/components/ui/primitives";

export default function WeeklyAnalyticsPage() {
  const {
    profile,
    settings,
    schedules,
    missedReasons,
    todayDateKey,
    nowMinutes,
    ensureScheduleWindow,
  } = useDayBloom();

  const [anchorDate, setAnchorDate] = useState(todayDateKey);
  const weekDates = useMemo(() => getMonToSatWeekDates(anchorDate), [anchorDate]);
  const prevWeekStart = addDaysToDateKey(weekDates[0], -7);

  useEffect(() => {
    void ensureScheduleWindow(prevWeekStart, weekDates[weekDates.length - 1]);
  }, [prevWeekStart, weekDates, ensureScheduleWindow]);

  const weekly = useMemo(
    () =>
      buildWeeklyAnalytics(anchorDate, schedules, missedReasons, {
        todayDateKey,
        nowMinutes,
        timezone: profile?.timezone ?? "Asia/Kolkata",
        usePriorityWeights: settings?.use_priority_weights ?? false,
        priorityWeights: settings?.priority_weights ?? DEFAULT_PRIORITY_WEIGHTS,
      }),
    [anchorDate, schedules, missedReasons, todayDateKey, nowMinutes, profile, settings]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Weekly Analytics
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Monday {weekly.weekStart} – Saturday {weekly.weekEnd} (Sunday
            excluded as rest day)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setAnchorDate((d) => addDaysToDateKey(d, -7))}
          >
            <ChevronLeft className="w-4 h-4" />
            Prev Week
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setAnchorDate((d) => addDaysToDateKey(d, 7))}
          >
            Next Week
            <ChevronRight className="w-4 h-4" />
          </Button>
          <a
            href={`/api/reports/export?format=pdf&scope=weekly&date=${weekly.weekStart}`}
          >
            <Button size="sm" variant="softPink">
              <Download className="w-4 h-4" />
              Export PDF
            </Button>
          </a>
          <a
            href={`/api/reports/export?format=csv&scope=weekly&date=${weekly.weekStart}`}
          >
            <Button size="sm" variant="secondary">
              <FileSpreadsheet className="w-4 h-4" />
              CSV
            </Button>
          </a>
        </div>
      </div>

      {/* Signature Connected Dot/Line Chart */}
      <WeeklyProductivityChart points={weekly.points} />

      {/* Weekly Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Weekly Average</p>
          <p className="text-2xl font-bold text-[var(--text-main)] mt-1">
            {weekly.averagePct !== null ? `${weekly.averagePct}%` : "—"}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] mt-1">
            {weekly.comparison.productivityDelta !== null ? (
              <span className="inline-flex items-center gap-1 font-semibold">
                {weekly.comparison.productivityDelta >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 text-[#379458]" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 text-[#c84e69]" />
                )}
                {weekly.comparison.productivityDelta >= 0 ? "+" : ""}
                {weekly.comparison.productivityDelta} pts vs last week
              </span>
            ) : (
              "First tracked week"
            )}
          </p>
        </Card>

        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Best & Lowest Day</p>
          <p className="text-sm font-bold text-[var(--status-completed-ink)] mt-1">
            Best:{" "}
            {weekly.bestDay
              ? `${weekly.bestDay.dayShort} (${weekly.bestDay.pct}%)`
              : "—"}
          </p>
          <p className="text-sm font-bold text-[var(--status-missed-ink)] mt-1">
            Lowest:{" "}
            {weekly.lowestDay
              ? `${weekly.lowestDay.dayShort} (${weekly.lowestDay.pct}%)`
              : "—"}
          </p>
        </Card>

        <Card>
          <p className="text-xs text-[var(--text-secondary)]">
            Activity Counts
          </p>
          <p className="text-lg font-bold text-[var(--text-main)] mt-1">
            {weekly.totalCompleted} done · {weekly.totalPartial} partial
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {weekly.totalMissed} missed · {weekly.completionRate}% rate
          </p>
        </Card>

        <Card>
          <p className="text-xs text-[var(--text-secondary)]">
            Planned vs Tracked Hours
          </p>
          <p className="text-lg font-bold text-[var(--text-main)] mt-1">
            {weekly.actualHours}h / {weekly.plannedHours}h
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] mt-1 truncate">
            Top: {weekly.mostConsistentCategory?.categoryName ?? "—"}
          </p>
        </Card>
      </div>

      {/* Week-over-Week Comparison */}
      <Card className="space-y-3">
        <h2 className="font-semibold text-base text-[var(--text-main)]">
          Week-over-Week Comparison
        </h2>
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-2xl bg-[var(--muted)]/60 p-3.5">
            <p className="text-[var(--text-secondary)]">Productivity Change</p>
            <p className="text-lg font-bold mt-1">
              {weekly.comparison.productivityDelta !== null
                ? `${weekly.comparison.productivityDelta >= 0 ? "+" : ""}${
                    weekly.comparison.productivityDelta
                  }%`
                : "No prior week data"}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--muted)]/60 p-3.5">
            <p className="text-[var(--text-secondary)]">Completion Rate Change</p>
            <p className="text-lg font-bold mt-1">
              {weekly.comparison.completionRateDelta !== null
                ? `${weekly.comparison.completionRateDelta >= 0 ? "+" : ""}${
                    weekly.comparison.completionRateDelta
                  }%`
                : "No prior week data"}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--muted)]/60 p-3.5">
            <p className="text-[var(--text-secondary)]">Missed Tasks Change</p>
            <p className="text-lg font-bold mt-1">
              {weekly.comparison.missedTaskDelta !== null
                ? `${weekly.comparison.missedTaskDelta >= 0 ? "+" : ""}${
                    weekly.comparison.missedTaskDelta
                  }`
                : "No prior week data"}
            </p>
          </div>
        </div>
      </Card>

      {/* In-Depth Written Report (10 evidence-backed questions) */}
      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold text-base text-[var(--text-main)]">
            In-Depth Weekly Analysis
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Every statement below is generated strictly from your recorded
            activities and reasons.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          {weekly.writtenReport.map((item) => (
            <div
              key={item.question}
              className="rounded-2xl border border-[var(--border-soft)] bg-[var(--muted)]/40 p-4 space-y-1.5"
            >
              <p className="text-xs font-bold text-[var(--text-main)]">
                {item.question}
              </p>
              <p className="text-xs text-[var(--text-main)] leading-relaxed">
                {item.answer}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Evidence: {item.evidence}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
