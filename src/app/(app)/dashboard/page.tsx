"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Clock,
  Flame,
  Lightbulb,
  PieChart,
  Split,
  XCircle,
} from "lucide-react";
import {
  buildWeeklyAnalytics,
  generateRuleBasedInsights,
} from "@/lib/domain/analytics";
import {
  classifyActivityTiming,
  findCurrentAndNextActivity,
  formatDurationLabel,
} from "@/lib/domain/schedule";
import {
  calculateDailyProductivity,
  DEFAULT_PRIORITY_WEIGHTS,
} from "@/lib/domain/scoring";
import { formatTimeDisplay, timeStringToMinutes } from "@/lib/domain/timezone";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { TaskActionModals } from "@/components/accountability/TaskActionModals";
import { WeeklyProductivityChart } from "@/components/analytics/WeeklyProductivityChart";
import { RestDayCard } from "@/components/dashboard/RestDayCard";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import {
  Button,
  Card,
  ProgressRing,
  StatusBadge,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { ActivitySchedule } from "@/types/daybloom";

export default function DashboardPage() {
  const {
    profile,
    settings,
    schedules,
    missedReasons,
    todayDateKey,
    nowMinutes,
    isSundayToday,
    clockParts,
    updateCompletion,
    refreshAll,
    showToast,
  } = useDayBloom();

  const [modalTarget, setModalTarget] = useState<{
    schedule: ActivitySchedule;
    mode: "complete" | "partial" | "missed" | "reschedule";
  } | null>(null);

  const userName = profile?.full_name || "Bhondhuu";
  const timezone = profile?.timezone || "Asia/Kolkata";
  const clockFormat = settings?.clock_format || "12h";

  const todaySchedules = useMemo(
    () =>
      schedules
        .filter(
          (s) => s.scheduled_date === todayDateKey && s.status !== "cancelled"
        )
        .sort((a, b) => {
          const am = timeStringToMinutes(a.start_time) ?? 9999;
          const bm = timeStringToMinutes(b.start_time) ?? 9999;
          if (am !== bm) return am - bm;
          return a.sort_order - b.sort_order;
        }),
    [schedules, todayDateKey]
  );

  const todayStats = useMemo(
    () =>
      calculateDailyProductivity({
        dateKey: todayDateKey,
        schedules: todaySchedules,
        todayDateKey,
        nowMinutes,
        timezone,
        usePriorityWeights: settings?.use_priority_weights ?? false,
        priorityWeights: settings?.priority_weights ?? DEFAULT_PRIORITY_WEIGHTS,
      }),
    [todayDateKey, todaySchedules, nowMinutes, timezone, settings]
  );

  const { current, next, minutesUntilNext, overdueList } = useMemo(
    () => findCurrentAndNextActivity(todaySchedules, todayDateKey, nowMinutes),
    [todaySchedules, todayDateKey, nowMinutes]
  );

  const weeklyAnalytics = useMemo(
    () =>
      buildWeeklyAnalytics(todayDateKey, schedules, missedReasons, {
        todayDateKey,
        nowMinutes,
        timezone,
        usePriorityWeights: settings?.use_priority_weights ?? false,
        priorityWeights: settings?.priority_weights ?? DEFAULT_PRIORITY_WEIGHTS,
      }),
    [todayDateKey, schedules, missedReasons, nowMinutes, timezone, settings]
  );

  const quickInsights = useMemo(
    () =>
      generateRuleBasedInsights({
        weekly: weeklyAnalytics,
        schedules,
      }),
    [weeklyAnalytics, schedules]
  );

  async function handleQuickSplitDhaRest(sched: ActivitySchedule) {
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "split_dha_rest",
        schedule_id: sched.id,
        split_time: "14:00:00",
        dha_label: profile?.dha_label || "Dhaa",
      }),
    });
    if (res.ok) {
      await refreshAll();
      showToast("Split block into separate Dhaa and Rest sessions.");
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error ?? "Could not split block.", "error");
    }
  }

  function getCardStatusClasses(item: ActivitySchedule) {
    if (item.status === "completed") {
      return "bg-[var(--status-completed)]/35 border-[#95d6a4]";
    }
    if (item.status === "missed") {
      return "bg-[var(--status-missed)]/35 border-[#eea1b2]";
    }
    if (item.status === "partially_completed") {
      return "bg-[var(--status-partial)]/35 border-[#edd07c]";
    }
    return "bg-[var(--status-pending)]/25 border-[#9bd6f2]";
  }

  return (
    <div className="space-y-6">
      {/* Top Greeting Header */}
      <div className="daybloom-card p-6 bg-gradient-to-r from-[#EFF9FF] via-[#FFFFFF] to-[#FCE4EF]/70 dark:from-[#1b2b3d] dark:via-[#1a2234] dark:to-[#332232]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {clockParts.weekdayName} · {clockParts.dateDisplay}
            </p>
            <h1
              className="text-2xl sm:text-3xl font-bold text-[var(--text-main)] mt-1"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {clockParts.greeting}, {userName}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Your day. Your goals. Your growth.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-center rounded-2xl bg-[var(--card)]/90 border border-[var(--border-soft)] px-4 py-2.5 shadow-2xs">
            <Clock className="w-4 h-4 text-[#5ba8d6]" />
            <div>
              <p className="text-lg font-bold tabular-nums text-[var(--text-main)]">
                {clockParts.timeDisplay}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {timezone}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Sunday Rest-Day Enforcement */}
      {isSundayToday ? (
        <RestDayCard
          userName={userName}
          dateDisplay={clockParts.dateDisplay}
          timeDisplay={clockParts.timeDisplay}
        />
      ) : (
        <>
          {/* First Row: Today's Productivity + Counts */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <Card className="col-span-2 lg:col-span-1 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Today&apos;s Productivity
                </p>
                <p className="text-2xl font-bold text-[var(--text-main)] mt-1">
                  {todayStats?.current_pct ?? 0}%
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Future tasks excluded
                </p>
              </div>
              <ProgressRing
                percentage={todayStats?.current_pct ?? 0}
                size={76}
                strokeWidth={7}
              />
            </Card>

            <Card className="bg-[var(--status-completed)]/25">
              <p className="text-xs font-medium text-[var(--status-completed-ink)]">
                Completed
              </p>
              <p className="text-2xl font-bold text-[var(--text-main)] mt-1">
                {todayStats?.completed_count ?? 0}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Activities done
              </p>
            </Card>

            <Card className="bg-[var(--status-pending)]/25">
              <p className="text-xs font-medium text-[var(--status-pending-ink)]">
                Remaining
              </p>
              <p className="text-2xl font-bold text-[var(--text-main)] mt-1">
                {todayStats?.pending_count ?? 0}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Pending today
              </p>
            </Card>

            <Card className="bg-[var(--status-missed)]/25">
              <p className="text-xs font-medium text-[var(--status-missed-ink)]">
                Missed
              </p>
              <p className="text-2xl font-bold text-[var(--text-main)] mt-1">
                {todayStats?.missed_count ?? 0}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                With reasons logged
              </p>
            </Card>

            <Card className="bg-[var(--status-partial)]/25">
              <p className="text-xs font-medium text-[var(--status-partial-ink)]">
                Partial
              </p>
              <p className="text-2xl font-bold text-[var(--text-main)] mt-1">
                {todayStats?.partial_count ?? 0}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                In-progress credit
              </p>
            </Card>
          </div>

          {/* Middle Grid: Chronological Timetable + Contextual Right Panel */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Timetable Column */}
            <div className="lg:col-span-8 space-y-4">
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--text-main)]">
                      Today&apos;s Timetable
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Tap a quick action to log completion, partial progress, or
                      a reflection.
                    </p>
                  </div>
                  <Link
                    href="/routine"
                    className="text-xs font-semibold text-[#3b8db5] hover:underline"
                  >
                    Customize Routine →
                  </Link>
                </div>

                {/* Horizontal daily progress bar */}
                <div className="mb-5 space-y-1.5">
                  <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Daily Progress</span>
                    <span>
                      {todayStats?.completed_count ?? 0} /{" "}
                      {todayStats?.total_eligible_count ?? 0} tasks
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[var(--muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full daybloom-pill-gradient transition-all duration-500"
                      style={{ width: `${todayStats?.current_pct ?? 0}%` }}
                    />
                  </div>
                </div>

                {todaySchedules.length === 0 ? (
                  <div className="text-center py-10 space-y-3">
                    <p className="text-sm text-[var(--text-secondary)]">
                      No activities scheduled for today yet.
                    </p>
                    <Link href="/routine">
                      <Button size="sm">Build Your Routine</Button>
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {todaySchedules.map((item) => {
                      const timing = classifyActivityTiming(
                        item,
                        todayDateKey,
                        nowMinutes
                      );
                      const isCurrent = current?.id === item.id;
                      const isNext = next?.id === item.id;
                      const isOverdue = timing.state === "overdue";
                      const isCombinedDha =
                        item.title_snapshot.toLowerCase().includes("+ rest") &&
                        item.status === "pending";

                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "rounded-2xl border p-4 transition-all",
                            getCardStatusClasses(item),
                            isCurrent && "ring-2 ring-[#87CEEB]",
                            isOverdue && "ring-2 ring-[#F4A6B7]"
                          )}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/60 shadow-2xs"
                                style={{
                                  backgroundColor:
                                    item.category_color_snapshot || "#B9E5FA",
                                }}
                              >
                                <CategoryIcon
                                  name={item.category_icon_snapshot}
                                  className="w-4 h-4 text-[#344054]"
                                />
                              </div>

                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="font-semibold text-sm text-[var(--text-main)]">
                                    {item.title_snapshot}
                                  </h3>
                                  <StatusBadge
                                    status={item.status}
                                    completionPct={
                                      item.completion?.completion_pct
                                    }
                                  />
                                  {isCurrent ? (
                                    <span className="rounded-full bg-[#87CEEB] px-2 py-0.5 text-[10px] font-bold text-[#1e3148]">
                                      Happening Now
                                    </span>
                                  ) : null}
                                  {isNext ? (
                                    <span className="rounded-full bg-[#FCE4EF] px-2 py-0.5 text-[10px] font-bold text-[#5e2340]">
                                      Next Up
                                    </span>
                                  ) : null}
                                  {isOverdue ? (
                                    <span className="rounded-full bg-[#F4A6B7] px-2 py-0.5 text-[10px] font-bold text-[#6d192f]">
                                      Needs Check-in
                                    </span>
                                  ) : null}
                                </div>

                                <p className="text-xs text-[var(--text-secondary)]">
                                  {item.mode === "timetable" && item.start_time
                                    ? `${formatTimeDisplay(
                                        item.start_time,
                                        clockFormat
                                      )}${
                                        item.is_milestone
                                          ? " · Milestone"
                                          : ` – ${formatTimeDisplay(
                                              item.end_time,
                                              clockFormat
                                            )} · ${formatDurationLabel(
                                              item.duration_minutes
                                            )}`
                                      }`
                                    : "Flexible To-Do Task"}{" "}
                                  · {item.category_name_snapshot}
                                </p>

                                {item.missed_reason ? (
                                  <p className="text-[11px] text-[var(--status-missed-ink)] font-medium">
                                    Reason: {item.missed_reason.reason_category} —{" "}
                                    {item.missed_reason.written_explanation}
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            {/* One-handed interactive controls */}
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <Button
                                size="sm"
                                variant={
                                  item.status === "completed"
                                    ? "primary"
                                    : "secondary"
                                }
                                onClick={() =>
                                  updateCompletion({
                                    schedule_id: item.id,
                                    status: "completed",
                                    actual_duration_minutes:
                                      item.duration_minutes,
                                  })
                                }
                                title="Mark as Completed"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Done
                              </Button>

                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setModalTarget({
                                    schedule: item,
                                    mode: "partial",
                                  })
                                }
                                title="Mark Partially Completed"
                              >
                                <PieChart className="w-3.5 h-3.5" />
                                Partial
                              </Button>

                              <Button
                                size="sm"
                                variant="softPink"
                                onClick={() =>
                                  setModalTarget({
                                    schedule: item,
                                    mode: "missed",
                                  })
                                }
                                title="Mark Not Completed (requires reason)"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Missed
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  setModalTarget({
                                    schedule: item,
                                    mode: "reschedule",
                                  })
                                }
                                title="Reschedule"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                              </Button>

                              {isCombinedDha ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleQuickSplitDhaRest(item)}
                                  title="Divide into Dhaa and Rest"
                                >
                                  <Split className="w-3.5 h-3.5" />
                                  Split
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* Contextual Right Panel: Next Activity Countdown + Overdue + Quick Insights */}
            <div className="lg:col-span-4 space-y-4">
              <Card className="bg-gradient-to-br from-[#EFF9FF] to-[#FCE4EF]/60 dark:from-[#1d2c42] dark:to-[#332232]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                  <Flame className="w-4 h-4 text-[#e07a9c]" />
                  Live Focus & Countdown
                </div>

                {current ? (
                  <div className="mt-3 p-3.5 rounded-2xl bg-[var(--card)]/90 border border-[#87CEEB]">
                    <p className="text-[11px] font-semibold text-[#3b8db5]">
                      Current Activity
                    </p>
                    <p className="text-base font-bold text-[var(--text-main)] mt-0.5">
                      {current.title_snapshot}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Ends at {formatTimeDisplay(current.end_time, clockFormat)}
                    </p>
                  </div>
                ) : null}

                <div className="mt-3 p-4 rounded-2xl bg-[var(--card)] border border-[var(--border-soft)]">
                  {next ? (
                    <>
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">
                        Next up: {next.title_snapshot}
                      </p>
                      <p className="text-xl font-bold text-[var(--text-main)] mt-1">
                        {minutesUntilNext !== null
                          ? minutesUntilNext === 0
                            ? "Starting right now"
                            : minutesUntilNext >= 60
                            ? `Starts in ${Math.floor(
                                minutesUntilNext / 60
                              )}h ${minutesUntilNext % 60}m`
                            : `Starts in ${minutesUntilNext} minutes`
                          : "Upcoming"}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        Scheduled at{" "}
                        {formatTimeDisplay(next.start_time, clockFormat)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-[var(--text-main)]">
                        No more upcoming blocks today
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        Review any remaining check-ins or wind down for the
                        evening.
                      </p>
                    </>
                  )}
                </div>
              </Card>

              {overdueList.length > 0 ? (
                <Card className="border-[#F4A6B7] bg-[var(--status-missed)]/20">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--status-missed-ink)] mb-2">
                    <AlertTriangle className="w-4 h-4" />
                    Overdue Check-ins ({overdueList.length})
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mb-3">
                    These blocks have passed their scheduled end time. Mark them
                    completed, partial, or record why they were missed.
                  </p>
                  <div className="space-y-2">
                    {overdueList.slice(0, 4).map((ov) => (
                      <div
                        key={ov.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[var(--card)] p-2.5 text-xs border border-[var(--border-soft)]"
                      >
                        <span className="font-medium truncate">
                          {ov.title_snapshot}
                        </span>
                        <div className="flex gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateCompletion({
                                schedule_id: ov.id,
                                status: "completed",
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-[var(--status-completed)] text-[var(--status-completed-ink)] font-semibold cursor-pointer"
                          >
                            Done
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModalTarget({ schedule: ov, mode: "missed" })
                            }
                            className="px-2 py-1 rounded-lg bg-[var(--status-missed)] text-[var(--status-missed-ink)] font-semibold cursor-pointer"
                          >
                            Reason
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}

              <Card>
                <div className="flex items-center justify-between mb-3">
                  <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-main)]">
                    <Lightbulb className="w-4 h-4 text-[#f0b429]" />
                    Quick Insights
                  </span>
                  <Link
                    href="/insights"
                    className="text-xs text-[#3b8db5] hover:underline"
                  >
                    See all
                  </Link>
                </div>
                <div className="space-y-2.5">
                  {quickInsights.slice(0, 3).map((ins) => (
                    <div
                      key={ins.id}
                      className="rounded-xl bg-[var(--muted)]/70 p-3 text-xs space-y-1"
                    >
                      <p className="font-semibold text-[var(--text-main)]">
                        {ins.title}
                      </p>
                      <p className="text-[var(--text-secondary)]">
                        {ins.message}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>

          {/* Bottom: Signature Weekly Productivity Trend Chart */}
          <WeeklyProductivityChart
            points={weeklyAnalytics.points}
            title="This Week's Productivity Trend (Mon–Sat)"
            compact
          />
        </>
      )}

      <TaskActionModals
        key={`${modalTarget?.schedule.id ?? "none"}-${modalTarget?.mode ?? "none"}`}
        schedule={modalTarget?.schedule ?? null}
        mode={modalTarget?.mode ?? null}
        onClose={() => setModalTarget(null)}
      />
    </div>
  );
}
