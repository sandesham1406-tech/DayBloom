"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Lock,
  Scale,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  buildMonthlyAnalytics,
  buildWeeklyAnalytics,
  buildYearlyAnalytics,
  getProductivityPointColor,
  type MonthlyDayPoint,
} from "@/lib/domain/analytics";
import {
  calculateDailyProductivity,
  DEFAULT_PRIORITY_WEIGHTS,
} from "@/lib/domain/scoring";
import {
  addDaysToDateKey,
  getMonToSatWeekDates,
  getMonthWorkingAndRestDates,
  isSundayDateKey,
  REST_DAY_MESSAGE,
  WEEKDAY_SHORT_LABELS,
} from "@/lib/domain/sunday";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { WeeklyProductivityChart } from "@/components/analytics/WeeklyProductivityChart";
import {
  Button,
  Card,
  Input,
  ProgressRing,
  StatusBadge,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type PeriodFilter = "daily" | "weekly" | "monthly" | "yearly";
type SubTab = "overview" | "breakdown" | "report";

function AnalyticsHubInner() {
  const searchParams = useSearchParams();
  const initialPeriod = (searchParams.get("period") as PeriodFilter) || "weekly";

  const {
    profile,
    settings,
    schedules,
    missedReasons,
    history,
    todayDateKey,
    nowMinutes,
    ensureScheduleWindow,
    refreshAll,
    showToast,
  } = useDayBloom();

  const timezone = profile?.timezone ?? "Asia/Kolkata";
  const [period, setPeriod] = useState<PeriodFilter>(
    ["daily", "weekly", "monthly", "yearly"].includes(initialPeriod)
      ? initialPeriod
      : "weekly"
  );
  const [subTab, setSubTab] = useState<SubTab>("overview");
  const [anchorDate, setAnchorDate] = useState(todayDateKey);
  const [monthKey, setMonthKey] = useState(todayDateKey.slice(0, 7));
  const [yearKey, setYearKey] = useState(todayDateKey.slice(0, 4));

  const weekDates = useMemo(() => getMonToSatWeekDates(anchorDate), [anchorDate]);
  const prevWeekStart = addDaysToDateKey(weekDates[0], -7);

  useEffect(() => {
    if (period === "daily") {
      void ensureScheduleWindow(anchorDate, anchorDate);
    } else if (period === "weekly") {
      void ensureScheduleWindow(prevWeekStart, weekDates[weekDates.length - 1]);
    } else if (period === "monthly") {
      const { allDates } = getMonthWorkingAndRestDates(monthKey);
      void ensureScheduleWindow(allDates[0], allDates[allDates.length - 1]);
    } else {
      void ensureScheduleWindow(`${yearKey}-01-01`, `${yearKey}-12-31`);
    }
  }, [period, anchorDate, prevWeekStart, weekDates, monthKey, yearKey, ensureScheduleWindow]);

  const ctx = useMemo(
    () => ({
      todayDateKey,
      nowMinutes,
      timezone,
      usePriorityWeights: settings?.use_priority_weights ?? false,
      priorityWeights: settings?.priority_weights ?? DEFAULT_PRIORITY_WEIGHTS,
    }),
    [todayDateKey, nowMinutes, timezone, settings]
  );

  // Daily
  const daySchedules = useMemo(
    () =>
      schedules.filter(
        (s) => s.scheduled_date === anchorDate && s.status !== "cancelled"
      ),
    [schedules, anchorDate]
  );
  const dailySnap = useMemo(
    () =>
      calculateDailyProductivity({
        dateKey: anchorDate,
        schedules: daySchedules,
        ...ctx,
      }),
    [anchorDate, daySchedules, ctx]
  );
  const dayHistory = useMemo(
    () => history.filter((h) => h.scheduled_date === anchorDate),
    [history, anchorDate]
  );

  // Weekly
  const weekly = useMemo(
    () => buildWeeklyAnalytics(anchorDate, schedules, missedReasons, ctx),
    [anchorDate, schedules, missedReasons, ctx]
  );

  // Monthly
  const monthly = useMemo(
    () => buildMonthlyAnalytics(monthKey, schedules, missedReasons, ctx),
    [monthKey, schedules, missedReasons, ctx]
  );

  // Yearly
  const yearly = useMemo(
    () => buildYearlyAnalytics(yearKey, schedules, missedReasons, ctx),
    [yearKey, schedules, missedReasons, ctx]
  );

  async function togglePriorityWeights() {
    const next = !settings?.use_priority_weights;
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ use_priority_weights: next }),
    });
    await refreshAll();
    showToast(
      next
        ? "Enabled priority-weighted daily scoring."
        : "Switched to equal-weight daily scoring."
    );
  }

  const firstIso = monthly.heatmapCells[0]?.isoWeekday ?? 1;
  const leadingBlanks = firstIso - 1;

  const exportScope = period === "yearly" ? "monthly" : period;
  const exportDate =
    period === "monthly"
      ? `${monthKey}-01`
      : period === "yearly"
      ? `${yearKey}-12-01`
      : anchorDate;

  return (
    <div className="space-y-4">
      {/* Header + Period Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Performance Analytics
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Daily, Weekly, Monthly, and Yearly progress in one view (Sundays
            always excluded as Rest Day).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Filter */}
          <div className="flex bg-[var(--card)] border border-[var(--border-soft)] rounded-2xl p-1">
            {(["daily", "weekly", "monthly", "yearly"] as PeriodFilter[]).map(
              (p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPeriod(p);
                    setSubTab("overview");
                  }}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer transition",
                    period === p
                      ? "bg-gradient-to-r from-[#FCE4EF] to-[#EFF9FF] text-[#4e1d36] shadow-2xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                  )}
                >
                  {p}
                </button>
              )
            )}
          </div>

          <a
            href={`/api/reports/export?format=pdf&scope=${exportScope}&date=${exportDate}`}
          >
            <Button size="sm" variant="softPink">
              <Download className="w-4 h-4" />
              Export PDF
            </Button>
          </a>
        </div>
      </div>

      {/* Period Navigation + Sub-Tab Controls (keeps page short without long scroll) */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {period === "daily" ? (
            <>
              <Input
                type="date"
                value={anchorDate}
                onChange={(e) => setAnchorDate(e.target.value)}
                className="w-40 h-8 text-xs"
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={togglePriorityWeights}
              >
                <Scale className="w-3.5 h-3.5" />
                {settings?.use_priority_weights
                  ? "Weighted: ON"
                  : "Equal Weights"}
              </Button>
            </>
          ) : null}

          {period === "weekly" ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setAnchorDate((d) => addDaysToDateKey(d, -7))}
              >
                <ChevronLeft className="w-4 h-4" />
                Prev Week
              </Button>
              <span className="text-xs font-semibold px-2">
                {weekly.weekStart} → {weekly.weekEnd}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setAnchorDate((d) => addDaysToDateKey(d, 7))}
              >
                Next Week
                <ChevronRight className="w-4 h-4" />
              </Button>
            </>
          ) : null}

          {period === "monthly" ? (
            <Input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="w-40 h-8 text-xs"
            />
          ) : null}

          {period === "yearly" ? (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setYearKey((y) => String(Number(y) - 1))}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-xs font-bold px-2">{yearKey}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setYearKey((y) => String(Number(y) + 1))}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          ) : null}
        </div>

        {/* Sub-tabs inside the selected period */}
        <div className="flex bg-[var(--muted)] rounded-xl p-1 gap-1">
          {(
            [
              { id: "overview", label: "Chart & Summary" },
              { id: "breakdown", label: "Heatmap & Breakdown" },
              { id: "report", label: "Written Report" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={cn(
                "px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition",
                subTab === t.id
                  ? "bg-[var(--card)] text-[var(--text-main)] shadow-2xs"
                  : "text-[var(--text-secondary)]"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Card>

      {/* ==================== DAILY VIEW ==================== */}
      {period === "daily" ? (
        isSundayDateKey(anchorDate) ? (
          <Card className="p-8 text-center bg-[var(--status-rest)]/65">
            <p className="text-base font-semibold text-[var(--status-rest-ink)]">
              {REST_DAY_MESSAGE}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Sunday has no productivity score or task obligations.
            </p>
          </Card>
        ) : subTab === "overview" ? (
          <div className="grid md:grid-cols-3 gap-4">
            <Card className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--text-main)]">
                  Daily Progress Score
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Earned {dailySnap?.earned_weight ?? 0} /{" "}
                  {dailySnap?.total_weight ?? 0} weight
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {dailySnap?.completed_count ?? 0} done ·{" "}
                  {dailySnap?.missed_count ?? 0} missed
                </p>
              </div>
              <ProgressRing percentage={dailySnap?.current_pct ?? 0} />
            </Card>
            <Card>
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                <Calculator className="w-4 h-4 text-[#d86c97]" />
                How Daily Score Is Calculated
              </div>
              <p className="text-xs text-[var(--text-main)] mt-2 leading-relaxed">
                (Completed Weight + Partial Weight) ÷ Total Eligible Weight ×
                100. Unstarted upcoming tasks do not lower your live score.
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Day Breakdown
              </p>
              <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                <div>Done: <strong>{dailySnap?.completed_count ?? 0}</strong></div>
                <div>Partial: <strong>{dailySnap?.partial_count ?? 0}</strong></div>
                <div>Missed: <strong>{dailySnap?.missed_count ?? 0}</strong></div>
                <div>Pending: <strong>{dailySnap?.pending_count ?? 0}</strong></div>
                <div>Planned: <strong>{dailySnap?.planned_minutes ?? 0}m</strong></div>
                <div>Tracked: <strong>{dailySnap?.actual_minutes ?? 0}m</strong></div>
              </div>
            </Card>
          </div>
        ) : subTab === "breakdown" ? (
          <Card className="space-y-2.5">
            <h2 className="font-semibold text-sm">
              Scheduled Tasks on {anchorDate} ({daySchedules.length})
            </h2>
            {daySchedules.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-[var(--border-soft)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{s.title_snapshot}</span>
                  <StatusBadge
                    status={s.status}
                    completionPct={s.completion?.completion_pct}
                  />
                  {s.status !== "pending" ? (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                      <Lock className="w-3 h-3" /> Locked
                    </span>
                  ) : null}
                </div>
                <span className="text-[var(--text-secondary)]">
                  {s.category_name_snapshot}
                </span>
              </div>
            ))}
          </Card>
        ) : (
          <Card className="space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <History className="w-4 h-4 text-[#d86c97]" />
              Audit Trail for {anchorDate}
            </div>
            {dayHistory.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-4">
                No locked actions logged on this date yet.
              </p>
            ) : (
              dayHistory.map((h) => (
                <div
                  key={h.id}
                  className="rounded-xl bg-[var(--muted)]/60 p-3 text-xs flex justify-between"
                >
                  <span>
                    <strong>{h.action.replace(/_/g, " ")}</strong>:{" "}
                    {h.previous_status ?? "—"} → {h.new_status ?? "—"}
                    {h.note ? ` · ${h.note}` : ""}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    {new Date(h.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </Card>
        )
      ) : null}

      {/* ==================== WEEKLY VIEW ==================== */}
      {period === "weekly" ? (
        subTab === "overview" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Card>
                <p className="text-xs text-[var(--text-secondary)]">
                  Weekly Avg
                </p>
                <p className="text-2xl font-bold mt-1">
                  {weekly.averagePct !== null ? `${weekly.averagePct}%` : "—"}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Mean score across active Mon–Sat days
                </p>
              </Card>
              <Card>
                <p className="text-xs text-[var(--text-secondary)]">
                  Best / Lowest Day
                </p>
                <p className="text-xs font-bold text-[var(--status-completed-ink)] mt-1">
                  Best: {weekly.bestDay ? `${weekly.bestDay.dayShort} (${weekly.bestDay.pct}%)` : "—"}
                </p>
                <p className="text-xs font-bold text-[var(--status-missed-ink)] mt-1">
                  Low: {weekly.lowestDay ? `${weekly.lowestDay.dayShort} (${weekly.lowestDay.pct}%)` : "—"}
                </p>
              </Card>
              <Card>
                <p className="text-xs text-[var(--text-secondary)]">
                  Task Summary
                </p>
                <p className="text-base font-bold mt-1">
                  {weekly.totalCompleted} done · {weekly.totalPartial} partial
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {weekly.totalMissed} missed · {weekly.completionRate}% rate
                </p>
              </Card>
              <Card>
                <p className="text-xs text-[var(--text-secondary)]">
                  Week-over-Week
                </p>
                <p className="text-lg font-bold mt-1 flex items-center gap-1">
                  {weekly.comparison.productivityDelta !== null ? (
                    <>
                      {weekly.comparison.productivityDelta >= 0 ? (
                        <TrendingUp className="w-4 h-4 text-[#379458]" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-[#c84e69]" />
                      )}
                      {weekly.comparison.productivityDelta >= 0 ? "+" : ""}
                      {weekly.comparison.productivityDelta}%
                    </>
                  ) : (
                    "First week"
                  )}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Compared to prior Mon–Sat
                </p>
              </Card>
            </div>

            <WeeklyProductivityChart points={weekly.points} compact />
          </div>
        ) : subTab === "breakdown" ? (
          <div className="grid md:grid-cols-2 gap-4">
            <Card className="space-y-3">
              <h2 className="font-semibold text-sm">
                Week-over-Week Comparison
              </h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between p-2.5 rounded-xl bg-[var(--muted)]/50">
                  <span>Productivity Change</span>
                  <strong>
                    {weekly.comparison.productivityDelta !== null
                      ? `${weekly.comparison.productivityDelta >= 0 ? "+" : ""}${weekly.comparison.productivityDelta}%`
                      : "No prior week"}
                  </strong>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-[var(--muted)]/50">
                  <span>Completion Rate Change</span>
                  <strong>
                    {weekly.comparison.completionRateDelta !== null
                      ? `${weekly.comparison.completionRateDelta >= 0 ? "+" : ""}${weekly.comparison.completionRateDelta}%`
                      : "No prior week"}
                  </strong>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-[var(--muted)]/50">
                  <span>Planned vs Tracked Hours</span>
                  <strong>
                    {weekly.actualHours}h / {weekly.plannedHours}h
                  </strong>
                </div>
              </div>
            </Card>
            <Card className="space-y-2.5">
              <h2 className="font-semibold text-sm">Category Consistency</h2>
              {weekly.categoryStats.slice(0, 6).map((c) => (
                <div key={c.categoryName} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium">{c.categoryName}</span>
                    <strong>{c.completionPct}%</strong>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${c.completionPct}%`,
                        backgroundColor: c.categoryColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </Card>
          </div>
        ) : (
          <Card className="grid md:grid-cols-2 gap-3">
            {weekly.writtenReport.map((item) => (
              <div
                key={item.question}
                className="rounded-2xl border border-[var(--border-soft)] bg-[var(--muted)]/40 p-3.5 space-y-1"
              >
                <p className="text-xs font-bold text-[var(--text-main)]">
                  {item.question}
                </p>
                <p className="text-xs text-[var(--text-main)]">{item.answer}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Evidence: {item.evidence}
                </p>
              </div>
            ))}
          </Card>
        )
      ) : null}

      {/* ==================== MONTHLY VIEW ==================== */}
      {period === "monthly" ? (
        subTab === "overview" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <Card>
                <p className="text-xs font-semibold text-[var(--text-main)]">
                  Monthly Avg
                </p>
                <p className="text-2xl font-bold mt-1">
                  {monthly.averagePct !== null ? `${monthly.averagePct}%` : "—"}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Mean score of active Mon–Sat days in {monthKey}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold text-[var(--text-main)]">
                  Best / Lowest Day
                </p>
                <p className="text-xs font-bold text-[var(--status-completed-ink)] mt-1">
                  High:{" "}
                  {monthly.bestDay
                    ? `${monthly.bestDay.label} (${monthly.bestDay.pct}%)`
                    : "—"}
                </p>
                <p className="text-xs font-bold text-[var(--status-missed-ink)] mt-0.5">
                  Low:{" "}
                  {monthly.lowestDay
                    ? `${monthly.lowestDay.label} (${monthly.lowestDay.pct}%)`
                    : "—"}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Top & lowest scored days
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold text-[var(--text-main)]">
                  Task Summary
                </p>
                <p className="text-base font-bold mt-1">
                  {monthly.totalCompleted} done · {monthly.totalPartial} partial
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  {monthly.totalMissed} missed total in {monthKey}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold text-[var(--text-main)]">
                  Study Hours
                </p>
                <p className="text-2xl font-bold mt-1">{monthly.studyHours}h</p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Completed Subject & Study block hours
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold text-[var(--text-main)]">
                  Walk & Exercise
                </p>
                <p className="text-2xl font-bold mt-1">
                  {monthly.exerciseHours}h
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Completed Health & Walk block hours
                </p>
              </Card>
            </div>

            <Card className="space-y-2">
              <h2 className="font-semibold text-sm">
                Daily Productivity Trend ({monthKey})
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={monthly.chartPoints}
                    margin={{ top: 16, right: 16, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="4 4"
                      stroke="var(--border-soft)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="dayNumber"
                      tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload as MonthlyDayPoint;
                        return (
                          <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] shadow-lg p-3 text-xs">
                            <p className="font-bold">{pt.dateKey}</p>
                            <p className="font-semibold">
                              {pt.pct !== null ? `${pt.pct}%` : "No active record"}
                            </p>
                            <p className="text-[var(--text-secondary)]">
                              {pt.statusSummary}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="pct"
                      stroke="#F6B6D2"
                      strokeWidth={2.5}
                      connectNulls={false}
                      dot={(props) => {
                        const pt = props.payload as MonthlyDayPoint;
                        if (
                          props.cx === undefined ||
                          props.cy === undefined ||
                          pt?.pct === null
                        ) {
                          return <g key={props.index} />;
                        }
                        return (
                          <circle
                            key={pt.dateKey}
                            cx={props.cx}
                            cy={props.cy}
                            r={4.5}
                            fill={getProductivityPointColor(pt.pct)}
                            stroke="#FFFFFF"
                            strokeWidth={1.5}
                          />
                        );
                      }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        ) : subTab === "breakdown" ? (
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-sm">
                Monthly Heatmap ({monthKey})
              </h2>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                <span className="px-2 py-0.5 rounded bg-[#FCE4EF] text-[#344054]">0–20%</span>
                <span className="px-2 py-0.5 rounded bg-[#F6B6D2] text-[#344054]">21–40%</span>
                <span className="px-2 py-0.5 rounded bg-[#D4EFFC] text-[#344054]">41–60%</span>
                <span className="px-2 py-0.5 rounded bg-[#87CEEB] text-[#344054]">61–80%</span>
                <span className="px-2 py-0.5 rounded bg-[#6BC497] text-[#173d29]">81–100%</span>
                <span className="px-2 py-0.5 rounded bg-[#E7DDF9] text-[#4a3575]">REST DAY</span>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold text-[var(--text-secondary)]">
              {[1, 2, 3, 4, 5, 6, 7].map((wd) => (
                <div key={wd}>{WEEKDAY_SHORT_LABELS[wd]}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: leadingBlanks }).map((_, i) => (
                <div key={`b-${i}`} />
              ))}
              {monthly.heatmapCells.map((cell) => (
                <div
                  key={cell.dateKey}
                  className="rounded-xl p-2 min-h-13 flex flex-col justify-between text-[#344054]"
                  style={{ backgroundColor: cell.bg }}
                >
                  <span className="text-[11px] font-bold">{cell.dayNumber}</span>
                  <span className="text-[10px] font-semibold truncate">
                    {cell.label}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <Card className="grid md:grid-cols-3 gap-3">
            {monthly.writtenReport.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-[var(--border-soft)] bg-[var(--muted)]/40 p-3.5 space-y-1"
              >
                <p className="text-xs font-bold">{item.title}</p>
                <p className="text-xs text-[var(--text-secondary)]">{item.detail}</p>
              </div>
            ))}
          </Card>
        )
      ) : null}

      {/* ==================== YEARLY VIEW ==================== */}
      {period === "yearly" ? (
        subTab === "overview" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <Card>
                <p className="text-xs font-semibold">Yearly Avg</p>
                <p className="text-2xl font-bold mt-1">
                  {yearly.averagePct !== null ? `${yearly.averagePct}%` : "—"}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Mean score across active months in {yearKey}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold">Best / Lowest Month</p>
                <p className="text-xs font-bold text-[var(--status-completed-ink)] mt-1">
                  Best:{" "}
                  {yearly.bestMonth
                    ? `${yearly.bestMonth.monthLabel} (${yearly.bestMonth.averagePct}%)`
                    : "—"}
                </p>
                <p className="text-xs font-bold text-[var(--status-missed-ink)] mt-0.5">
                  Low:{" "}
                  {yearly.lowestMonth
                    ? `${yearly.lowestMonth.monthLabel} (${yearly.lowestMonth.averagePct}%)`
                    : "—"}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold">Year Task Summary</p>
                <p className="text-base font-bold mt-1">
                  {yearly.totalCompleted} done · {yearly.totalPartial} partial
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {yearly.totalMissed} missed across {yearKey}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold">Total Study Hours</p>
                <p className="text-2xl font-bold mt-1">
                  {yearly.totalStudyHours}h
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold">Walk & Exercise</p>
                <p className="text-2xl font-bold mt-1">
                  {yearly.totalExerciseHours}h
                </p>
              </Card>
            </div>

            <Card className="space-y-2">
              <h2 className="font-semibold text-sm">
                Month-by-Month Productivity ({yearKey})
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={yearly.months}
                    margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="4 4"
                      stroke="var(--border-soft)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="monthLabel"
                      tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(val) =>
                        val !== null ? [`${val}%`, "Monthly Avg"] : ["—", "Monthly Avg"]
                      }
                    />
                    <Bar dataKey="averagePct" radius={[8, 8, 0, 0]}>
                      {yearly.months.map((m) => (
                        <Cell
                          key={m.monthKey}
                          fill={getProductivityPointColor(m.averagePct)}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        ) : (
          <Card className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {yearly.categoryStats.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] col-span-full py-6 text-center">
                No yearly category records logged for {yearKey} yet.
              </p>
            ) : (
              yearly.categoryStats.map((c) => (
                <div
                  key={c.categoryName}
                  className="rounded-2xl border border-[var(--border-soft)] p-3.5 text-xs space-y-1"
                >
                  <p className="font-bold">{c.categoryName}</p>
                  <p className="text-[var(--text-secondary)]">
                    Done {c.completedCount} · Partial {c.partialCount} · Missed{" "}
                    {c.missedCount}
                  </p>
                  <p className="font-semibold">{c.completionPct}% completion</p>
                </div>
              ))
            )}
          </Card>
        )
      ) : null}
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <AnalyticsHubInner />
    </Suspense>
  );
}
