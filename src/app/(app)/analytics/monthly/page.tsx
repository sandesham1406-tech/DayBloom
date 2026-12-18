"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, FileSpreadsheet } from "lucide-react";
import {
  buildMonthlyAnalytics,
  getProductivityPointColor,
  type MonthlyDayPoint,
} from "@/lib/domain/analytics";
import { DEFAULT_PRIORITY_WEIGHTS } from "@/lib/domain/scoring";
import { getMonthWorkingAndRestDates, WEEKDAY_SHORT_LABELS } from "@/lib/domain/sunday";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { Button, Card, Input } from "@/components/ui/primitives";

export default function MonthlyAnalyticsPage() {
  const {
    profile,
    settings,
    schedules,
    missedReasons,
    todayDateKey,
    nowMinutes,
    ensureScheduleWindow,
  } = useDayBloom();

  const [monthKey, setMonthKey] = useState(todayDateKey.slice(0, 7));

  useEffect(() => {
    const { allDates } = getMonthWorkingAndRestDates(monthKey);
    void ensureScheduleWindow(allDates[0], allDates[allDates.length - 1]);
  }, [monthKey, ensureScheduleWindow]);

  const monthly = useMemo(
    () =>
      buildMonthlyAnalytics(monthKey, schedules, missedReasons, {
        todayDateKey,
        nowMinutes,
        timezone: profile?.timezone ?? "Asia/Kolkata",
        usePriorityWeights: settings?.use_priority_weights ?? false,
        priorityWeights: settings?.priority_weights ?? DEFAULT_PRIORITY_WEIGHTS,
      }),
    [monthKey, schedules, missedReasons, todayDateKey, nowMinutes, profile, settings]
  );

  // Leading blanks for Monday-first heatmap calendar
  const firstIso = monthly.heatmapCells[0]?.isoWeekday ?? 1;
  const leadingBlanks = firstIso - 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Monthly Analytics & Heatmap
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Connected working-day progression and rest-respecting heatmap for{" "}
            {monthKey}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="w-40"
          />
          <a
            href={`/api/reports/export?format=pdf&scope=monthly&date=${monthKey}-01`}
          >
            <Button size="sm" variant="softPink">
              <Download className="w-4 h-4" />
              Export PDF
            </Button>
          </a>
          <a
            href={`/api/reports/export?format=csv&scope=monthly&date=${monthKey}-01`}
          >
            <Button size="sm" variant="secondary">
              <FileSpreadsheet className="w-4 h-4" />
              CSV
            </Button>
          </a>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Monthly Avg</p>
          <p className="text-2xl font-bold mt-1">
            {monthly.averagePct !== null ? `${monthly.averagePct}%` : "—"}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] mt-1">
            {monthly.previousMonthDelta !== null
              ? `${monthly.previousMonthDelta >= 0 ? "+" : ""}${
                  monthly.previousMonthDelta
                } pts vs prev`
              : "Active working days"}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Best / Lowest</p>
          <p className="text-xs font-bold text-[var(--status-completed-ink)] mt-1">
            High:{" "}
            {monthly.bestDay
              ? `${monthly.bestDay.label} (${monthly.bestDay.pct}%)`
              : "—"}
          </p>
          <p className="text-xs font-bold text-[var(--status-missed-ink)] mt-1">
            Low:{" "}
            {monthly.lowestDay
              ? `${monthly.lowestDay.label} (${monthly.lowestDay.pct}%)`
              : "—"}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Tasks Summary</p>
          <p className="text-lg font-bold mt-1">
            {monthly.totalCompleted} done
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {monthly.totalPartial} partial · {monthly.totalMissed} missed
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Study Hours</p>
          <p className="text-2xl font-bold mt-1">{monthly.studyHours}h</p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Subjects & study blocks
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Walk & Exercise</p>
          <p className="text-2xl font-bold mt-1">{monthly.exerciseHours}h</p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Health & fitness tracked
          </p>
        </Card>
      </div>

      {/* Connected Working-Day Graph (Sundays excluded, gaps not falsely bridged) */}
      <Card className="space-y-3">
        <div>
          <h2 className="font-semibold text-base text-[var(--text-main)]">
            Daily Productivity Across Working Days
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Sundays are excluded from data points; inactive days never draw
            misleading zero lines.
          </p>
        </div>
        <div className="h-68 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={monthly.chartPoints}
              margin={{ top: 20, right: 16, left: -12, bottom: 6 }}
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
                    <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] shadow-lg p-3 text-xs space-y-1">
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

      {/* Calendar Heatmap */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-base text-[var(--text-main)]">
              Monthly Consistency Heatmap
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Sunday cells are dedicated REST DAYS, never 0%.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold">
            <span className="px-2 py-0.5 rounded bg-[#FCE4EF] text-[#344054]">
              0–20%
            </span>
            <span className="px-2 py-0.5 rounded bg-[#F6B6D2] text-[#344054]">
              21–40%
            </span>
            <span className="px-2 py-0.5 rounded bg-[#D4EFFC] text-[#344054]">
              41–60%
            </span>
            <span className="px-2 py-0.5 rounded bg-[#87CEEB] text-[#344054]">
              61–80%
            </span>
            <span className="px-2 py-0.5 rounded bg-[#6BC497] text-[#173d29]">
              81–100%
            </span>
            <span className="px-2 py-0.5 rounded bg-[#E7DDF9] text-[#4a3575]">
              REST DAY
            </span>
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
              className="rounded-xl p-2 min-h-14 flex flex-col justify-between text-[#344054]"
              style={{ backgroundColor: cell.bg }}
              title={`${cell.dateKey}: ${cell.label}`}
            >
              <span className="text-[11px] font-bold">{cell.dayNumber}</span>
              <span className="text-[10px] font-semibold truncate">
                {cell.label}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Monthly Written Report */}
      <Card className="space-y-4">
        <h2 className="font-semibold text-base text-[var(--text-main)]">
          Monthly Performance Report
        </h2>
        <div className="grid md:grid-cols-3 gap-3">
          {monthly.writtenReport.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-[var(--border-soft)] bg-[var(--muted)]/40 p-4 space-y-1"
            >
              <p className="text-xs font-bold text-[var(--text-main)]">
                {item.title}
              </p>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
