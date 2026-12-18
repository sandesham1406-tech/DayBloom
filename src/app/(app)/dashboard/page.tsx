"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Check,
  Clock,
  Flame,
  Lightbulb,
  Lock,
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
  getTaskLockStatus,
} from "@/lib/domain/schedule";
import {
  calculateDailyProductivity,
  DEFAULT_PRIORITY_WEIGHTS,
} from "@/lib/domain/scoring";
import {
  formatTimeDisplay,
  minutesToTimeString,
  timeStringToMinutes,
} from "@/lib/domain/timezone";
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
    refreshAll,
    showToast,
  } = useDayBloom();

  const [rightTab, setRightTab] = useState<"focus" | "trend">("focus");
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

  const { current, next, minutesUntilNext } = useMemo(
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
    return "bg-gradient-to-r from-[#FFF7FB] to-[#F3FAFF] dark:from-[#261d2b] dark:to-[#1b2434] border-[var(--border-soft)]";
  }

  return (
    <div className="space-y-4">
      {/* Compact Pink + Sky Greeting Banner */}
      <div className="daybloom-card p-5 bg-gradient-to-r from-[#FCE4EF]/85 via-[#FFFFFF] to-[#EFF9FF] dark:from-[#381f35] dark:via-[#1d2133] dark:to-[#1c2e42]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#b63c73] dark:text-[#F6B6D2]">
              {clockParts.weekdayName} · {clockParts.dateDisplay}
            </p>
            <h1
              className="text-2xl sm:text-3xl font-bold text-[var(--text-main)] mt-0.5"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {clockParts.greeting}, {userName} 🌸
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Your day. Your goals. Your growth.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-center rounded-2xl bg-[var(--card)]/90 border border-[#F6B6D2]/70 px-4 py-2 shadow-2xs">
            <Clock className="w-4 h-4 text-[#d86c97]" />
            <div>
              <p className="text-base font-bold tabular-nums text-[var(--text-main)]">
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
          {/* Summary Row */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Card className="col-span-2 lg:col-span-1 p-4 flex items-center justify-between gap-3 border-[#F6B6D2]">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[var(--text-main)]">
                  Today&apos;s Score
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {todayStats?.completed_count ?? 0} of{" "}
                  {todayStats?.total_eligible_count ?? 0} tasks done
                </p>
                <p className="text-[10px] text-[var(--text-secondary)]">
                  Future tasks excluded
                </p>
              </div>
              <ProgressRing
                percentage={todayStats?.current_pct ?? 0}
                size={68}
                strokeWidth={7}
              />
            </Card>

            <Card className="p-4 bg-[var(--status-completed)]/25">
              <p className="text-xs font-medium text-[var(--status-completed-ink)]">
                Completed
              </p>
              <p className="text-2xl font-bold mt-0.5">
                {todayStats?.completed_count ?? 0}
              </p>
            </Card>

            <Card className="p-4 bg-[var(--status-pending)]/25">
              <p className="text-xs font-medium text-[var(--status-pending-ink)]">
                Remaining
              </p>
              <p className="text-2xl font-bold mt-0.5">
                {todayStats?.pending_count ?? 0}
              </p>
            </Card>

            <Card className="p-4 bg-[var(--status-missed)]/25">
              <p className="text-xs font-medium text-[var(--status-missed-ink)]">
                Missed
              </p>
              <p className="text-2xl font-bold mt-0.5">
                {todayStats?.missed_count ?? 0}
              </p>
            </Card>

            <Card className="p-4 bg-[var(--status-partial)]/25">
              <p className="text-xs font-medium text-[var(--status-partial-ink)]">
                Partial
              </p>
              <p className="text-2xl font-bold mt-0.5">
                {todayStats?.partial_count ?? 0}
              </p>
            </Card>
          </div>

          {/* Two-Column Compact Layout: Timetable (Scrollable Container) + Tabbed Focus/Trend Panel */}
          <div className="grid lg:grid-cols-12 gap-5 items-start">
            <Card className="lg:col-span-7 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[var(--text-main)]">
                    Today&apos;s Timetable
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Tasks unlock at start time & auto-lock 30m after end time.
                  </p>
                </div>
                <Link
                  href="/routine"
                  className="text-xs font-semibold text-[#c74f82] hover:underline"
                >
                  Edit Routine →
                </Link>
              </div>

              <div className="h-2 w-full rounded-full bg-[var(--muted)] overflow-hidden">
                <div
                  className="h-full rounded-full daybloom-pill-gradient transition-all duration-500"
                  style={{ width: `${todayStats?.current_pct ?? 0}%` }}
                />
              </div>

              {todaySchedules.length === 0 ? (
                <div className="text-center py-8 space-y-2">
                  <p className="text-sm text-[var(--text-secondary)]">
                    No activities scheduled for today yet.
                  </p>
                  <Link href="/routine">
                    <Button size="sm">Build Routine</Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                  {todaySchedules.map((item) => {
                    const timing = classifyActivityTiming(
                      item,
                      todayDateKey,
                      nowMinutes
                    );
                    const lock = getTaskLockStatus(
                      item,
                      todayDateKey,
                      nowMinutes
                    );
                    const isCurrent = current?.id === item.id;
                    const isNext = next?.id === item.id;
                    const isCombinedDha =
                      item.title_snapshot.toLowerCase().includes("+ rest") &&
                      item.status === "pending";

                    const unlockDisplay =
                      lock.unlocksAtMinutes !== null
                        ? formatTimeDisplay(
                            minutesToTimeString(lock.unlocksAtMinutes),
                            clockFormat
                          )
                        : null;

                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "rounded-2xl border p-3.5 space-y-3 transition-all",
                          getCardStatusClasses(item),
                          isCurrent && "ring-2 ring-[#F6B6D2]"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-white/70 shadow-2xs"
                              style={{
                                backgroundColor:
                                  item.category_color_snapshot || "#F6B6D2",
                              }}
                            >
                              <CategoryIcon
                                name={item.category_icon_snapshot}
                                className="w-4 h-4 text-[#344054]"
                              />
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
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
                                  <span className="rounded-full bg-[#F6B6D2] px-2 py-0.5 text-[10px] font-bold text-[#5e2340]">
                                    Active Now
                                  </span>
                                ) : null}
                                {isNext ? (
                                  <span className="rounded-full bg-[#B9E5FA] px-2 py-0.5 text-[10px] font-bold text-[#1b5472]">
                                    Next Up
                                  </span>
                                ) : null}
                              </div>

                              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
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
                                          )} (${formatDurationLabel(
                                            item.duration_minutes
                                          )})`
                                    }`
                                  : "Flexible To-Do"}{" "}
                                · {item.category_name_snapshot}
                              </p>

                              {item.missed_reason ? (
                                <p className="text-[11px] text-[var(--status-missed-ink)] font-medium mt-1">
                                  Reason: {item.missed_reason.reason_category} —{" "}
                                  {item.missed_reason.written_explanation}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          {/* Lock / Window Status Chip */}
                          <div className="shrink-0">
                            {lock.reason === "confirmed" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                                <Lock className="w-3 h-3" />
                                Locked
                              </span>
                            ) : lock.reason === "not_started_yet" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                                <Lock className="w-3 h-3" />
                                Unlocks {unlockDisplay}
                              </span>
                            ) : lock.reason === "buffer_expired" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-missed)] px-2.5 py-1 text-[10px] font-semibold text-[var(--status-missed-ink)]">
                                <Lock className="w-3 h-3" />
                                Window Closed
                              </span>
                            ) : lock.minutesLeftInWindow !== null &&
                              timing.hasEnded ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3D1] px-2.5 py-1 text-[10px] font-semibold text-[#6b4e0b]">
                                {lock.minutesLeftInWindow}m left to update
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Clear, Well-Spaced Action Buttons (only shown while unlocked or pending reschedule) */}
                        {lock.canInteract ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-soft)]/70">
                            <div className="grid grid-cols-3 gap-2 flex-1 min-w-[230px]">
                              <Button
                                size="sm"
                                variant="softGreen"
                                onClick={() =>
                                  setModalTarget({
                                    schedule: item,
                                    mode: "complete",
                                  })
                                }
                              >
                                <Check className="w-3.5 h-3.5" />
                                Done
                              </Button>

                              <Button
                                size="sm"
                                variant="softYellow"
                                onClick={() =>
                                  setModalTarget({
                                    schedule: item,
                                    mode: "partial",
                                  })
                                }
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
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Missed
                              </Button>
                            </div>

                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setModalTarget({
                                    schedule: item,
                                    mode: "reschedule",
                                  })
                                }
                                title="Reschedule"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                                Move
                              </Button>
                              {isCombinedDha ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleQuickSplitDhaRest(item)}
                                  title="Split into Dhaa and Rest"
                                >
                                  <Split className="w-3.5 h-3.5" />
                                  Split
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Right Panel with Compact Tabs (No long scrolling) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex bg-[var(--card)] border border-[var(--border-soft)] rounded-2xl p-1">
                <button
                  type="button"
                  onClick={() => setRightTab("focus")}
                  className={cn(
                    "flex-1 py-2 rounded-xl text-xs font-semibold cursor-pointer transition",
                    rightTab === "focus"
                      ? "bg-gradient-to-r from-[#FCE4EF] to-[#EFF9FF] text-[#4e1d36] shadow-2xs"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  Live Focus & Insights
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("trend")}
                  className={cn(
                    "flex-1 py-2 rounded-xl text-xs font-semibold cursor-pointer transition",
                    rightTab === "trend"
                      ? "bg-gradient-to-r from-[#FCE4EF] to-[#EFF9FF] text-[#4e1d36] shadow-2xs"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  Weekly Trend (Mon–Sat)
                </button>
              </div>

              {rightTab === "focus" ? (
                <div className="space-y-4">
                  <Card className="bg-gradient-to-br from-[#FCE4EF]/65 to-[#EFF9FF] dark:from-[#341f32] dark:to-[#1d2c42] space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#b63c73] dark:text-[#F6B6D2] uppercase tracking-wider">
                      <Flame className="w-4 h-4" />
                      Next Activity Countdown
                    </div>

                    {current ? (
                      <div className="p-3.5 rounded-2xl bg-[var(--card)]/95 border border-[#F6B6D2]">
                        <p className="text-[11px] font-semibold text-[#c74f82]">
                          Active Right Now
                        </p>
                        <p className="text-base font-bold text-[var(--text-main)]">
                          {current.title_snapshot}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Ends at{" "}
                          {formatTimeDisplay(current.end_time, clockFormat)}
                        </p>
                      </div>
                    ) : null}

                    <div className="p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--border-soft)]">
                      {next ? (
                        <>
                          <p className="text-xs font-semibold text-[var(--text-secondary)]">
                            Next up: {next.title_snapshot}
                          </p>
                          <p className="text-lg font-bold text-[var(--text-main)] mt-0.5">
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
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                            At {formatTimeDisplay(next.start_time, clockFormat)}
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-[var(--text-secondary)]">
                          No more upcoming blocks today — enjoy your evening!
                        </p>
                      )}
                    </div>
                  </Card>

                  <Card className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <Lightbulb className="w-4 h-4 text-[#f0b429]" />
                        Quick Insights
                      </span>
                      <Link
                        href="/insights"
                        className="text-xs text-[#c74f82] hover:underline font-medium"
                      >
                        All Insights →
                      </Link>
                    </div>
                    {quickInsights.slice(0, 3).map((ins) => (
                      <div
                        key={ins.id}
                        className="rounded-xl bg-[var(--muted)]/70 p-3 text-xs space-y-0.5"
                      >
                        <p className="font-semibold">{ins.title}</p>
                        <p className="text-[var(--text-secondary)]">
                          {ins.message}
                        </p>
                      </div>
                    ))}
                  </Card>
                </div>
              ) : (
                <WeeklyProductivityChart
                  points={weeklyAnalytics.points}
                  title="This Week (Mon–Sat)"
                  compact
                />
              )}
            </div>
          </div>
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
