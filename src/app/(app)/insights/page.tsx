"use client";

import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { HeartHandshake, Lightbulb, Sparkles } from "lucide-react";
import {
  buildCategoryStats,
  buildWeeklyAnalytics,
  generateRuleBasedInsights,
} from "@/lib/domain/analytics";
import { formatDurationLabel } from "@/lib/domain/schedule";
import { DEFAULT_PRIORITY_WEIGHTS } from "@/lib/domain/scoring";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Button, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export default function InsightsPage() {
  const {
    profile,
    settings,
    schedules,
    missedReasons,
    todayDateKey,
    nowMinutes,
    refreshAll,
    showToast,
  } = useDayBloom();

  const weekly = useMemo(
    () =>
      buildWeeklyAnalytics(todayDateKey, schedules, missedReasons, {
        todayDateKey,
        nowMinutes,
        timezone: profile?.timezone ?? "Asia/Kolkata",
        usePriorityWeights: settings?.use_priority_weights ?? false,
        priorityWeights: settings?.priority_weights ?? DEFAULT_PRIORITY_WEIGHTS,
      }),
    [todayDateKey, schedules, missedReasons, nowMinutes, profile, settings]
  );

  const insights = useMemo(
    () => generateRuleBasedInsights({ weekly, schedules }),
    [weekly, schedules]
  );

  const categoryStats = useMemo(
    () => buildCategoryStats(schedules),
    [schedules]
  );

  async function toggleAiInsights() {
    const next = !(settings?.ai_insights_enabled ?? true);
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ai_insights_enabled: next }),
    });
    await refreshAll();
    showToast(
      next
        ? "Enabled smart insight summaries."
        : "Disabled AI-assisted summaries (rule-based analytics remain active)."
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Insights & Category Performance
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Supportive, non-judgmental observations derived strictly from your
            recorded routines.
          </p>
        </div>

        <Button size="sm" variant="secondary" onClick={toggleAiInsights}>
          <Sparkles className="w-4 h-4" />
          Smart Summaries:{" "}
          {(settings?.ai_insights_enabled ?? true) ? "Enabled" : "Off"}
        </Button>
      </div>

      {/* Rule-Based Insights */}
      {(settings?.ai_insights_enabled ?? true) ? (
        <div className="grid md:grid-cols-2 gap-4">
          {insights.map((ins) => (
            <Card
              key={ins.id}
              className={cn(
                "space-y-2 border-l-4",
                ins.tone === "positive"
                  ? "border-l-[#6BC497]"
                  : ins.tone === "gentle"
                  ? "border-l-[#F6B6D2]"
                  : "border-l-[#87CEEB]"
              )}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-main)]">
                {ins.tone === "positive" ? (
                  <HeartHandshake className="w-4 h-4 text-[#4b9e68]" />
                ) : (
                  <Lightbulb className="w-4 h-4 text-[#5ba8d6]" />
                )}
                <span>{ins.title}</span>
              </div>
              <p className="text-sm text-[var(--text-main)] leading-relaxed">
                {ins.message}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {ins.evidence}
              </p>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-5 text-xs text-[var(--text-secondary)]">
          Smart insight cards are currently turned off. You can re-enable them
          above anytime; your category analytics below remain live.
        </Card>
      )}

      {/* Category-Wise Chart */}
      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold text-base text-[var(--text-main)]">
            Category-Wise Completion Percentage
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Compare consistency across classes, clinical postings, study blocks,
            and self-care.
          </p>
        </div>

        {categoryStats.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-8 text-center">
            No category records logged yet.
          </p>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryStats}
                margin={{ top: 10, right: 20, left: -12, bottom: 30 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border-soft)"
                  vertical={false}
                />
                <XAxis
                  dataKey="categoryName"
                  angle={-20}
                  textAnchor="end"
                  height={56}
                  tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                />
                <Tooltip formatter={(val) => [`${val}%`, "Completion"]} />
                <Bar dataKey="completionPct" radius={[8, 8, 0, 0]}>
                  {categoryStats.map((c) => (
                    <Cell key={c.categoryName} fill={c.categoryColor} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Category Table */}
      <Card className="overflow-x-auto">
        <h2 className="font-semibold text-base text-[var(--text-main)] mb-3">
          Category Breakdown
        </h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-soft)] text-[var(--text-secondary)]">
              <th className="py-2.5 pr-4">Category</th>
              <th className="py-2.5 px-3">Planned</th>
              <th className="py-2.5 px-3">Completed</th>
              <th className="py-2.5 px-3">Partial</th>
              <th className="py-2.5 px-3">Missed</th>
              <th className="py-2.5 px-3">Scheduled Time</th>
              <th className="py-2.5 pl-3 text-right">Completion %</th>
            </tr>
          </thead>
          <tbody>
            {categoryStats.map((c) => (
              <tr
                key={c.categoryName}
                className="border-b border-[var(--border-soft)]/60 last:border-none"
              >
                <td className="py-2.5 pr-4 font-semibold flex items-center gap-2">
                  <span
                    className="w-6 h-6 rounded-lg inline-flex items-center justify-center"
                    style={{ backgroundColor: c.categoryColor }}
                  >
                    <CategoryIcon
                      name={c.categoryIcon}
                      className="w-3.5 h-3.5 text-[#344054]"
                    />
                  </span>
                  {c.categoryName}
                </td>
                <td className="py-2.5 px-3">{c.plannedCount}</td>
                <td className="py-2.5 px-3">{c.completedCount}</td>
                <td className="py-2.5 px-3">{c.partialCount}</td>
                <td className="py-2.5 px-3">{c.missedCount}</td>
                <td className="py-2.5 px-3">
                  {formatDurationLabel(c.totalScheduledMinutes)}
                </td>
                <td className="py-2.5 pl-3 text-right font-bold">
                  {c.completionPct}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
