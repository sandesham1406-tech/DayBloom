"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, ChevronLeft, ChevronRight, Copy, Lock, PieChart, XCircle } from "lucide-react";
import { getTaskLockStatus } from "@/lib/domain/schedule";
import {
  addDaysToDateKey,
  getIsoWeekday,
  getMonToSatWeekDates,
  getMonthWorkingAndRestDates,
  isSundayDateKey,
  REST_DAY_MESSAGE,
  WEEKDAY_FULL_LABELS,
  WEEKDAY_SHORT_LABELS,
} from "@/lib/domain/sunday";
import { formatTimeDisplay } from "@/lib/domain/timezone";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { TaskActionModals } from "@/components/accountability/TaskActionModals";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { ActivitySchedule } from "@/types/daybloom";

type CalendarView = "daily" | "weekly" | "monthly";

export default function CalendarPage() {
  const {
    schedules,
    todayDateKey,
    nowMinutes,
    settings,
    ensureScheduleWindow,
    refreshAll,
    showToast,
  } = useDayBloom();
  const clockFormat = settings?.clock_format ?? "12h";

  const [view, setView] = useState<CalendarView>("weekly");
  const [selectedDate, setSelectedDate] = useState(
    isSundayDateKey(todayDateKey)
      ? addDaysToDateKey(todayDateKey, 1)
      : todayDateKey
  );
  const [monthKey, setMonthKey] = useState(todayDateKey.slice(0, 7));
  const [modalTarget, setModalTarget] = useState<{
    schedule: ActivitySchedule;
    mode: "complete" | "partial" | "missed" | "reschedule";
  } | null>(null);

  const weekDates = useMemo(
    () => getMonToSatWeekDates(selectedDate),
    [selectedDate]
  );
  const monthInfo = useMemo(
    () => getMonthWorkingAndRestDates(monthKey),
    [monthKey]
  );

  useEffect(() => {
    if (view === "monthly") {
      const first = monthInfo.allDates[0];
      const last = monthInfo.allDates[monthInfo.allDates.length - 1];
      void ensureScheduleWindow(first, last);
    } else {
      void ensureScheduleWindow(
        weekDates[0],
        weekDates[weekDates.length - 1]
      );
    }
  }, [view, weekDates, monthInfo, ensureScheduleWindow]);

  const schedulesByDate = useMemo(() => {
    const map = new Map<string, ActivitySchedule[]>();
    for (const s of schedules) {
      if (s.status === "cancelled") continue;
      const list = map.get(s.scheduled_date) ?? [];
      list.push(s);
      map.set(s.scheduled_date, list);
    }
    return map;
  }, [schedules]);

  const selectedSchedules = schedulesByDate.get(selectedDate) ?? [];

  function shiftPeriod(dir: -1 | 1) {
    if (view === "monthly") {
      const [yStr, mStr] = monthKey.split("-");
      let y = Number(yStr);
      let m = Number(mStr) + dir;
      if (m < 1) {
        m = 12;
        y -= 1;
      } else if (m > 12) {
        m = 1;
        y += 1;
      }
      const nextKey = `${y}-${String(m).padStart(2, "0")}`;
      setMonthKey(nextKey);
      setSelectedDate(`${nextKey}-01`);
    } else if (view === "weekly") {
      setSelectedDate((d) => addDaysToDateKey(d, dir * 7));
    } else {
      setSelectedDate((d) => addDaysToDateKey(d, dir));
    }
  }

  async function duplicateToNextDay(sourceDate: string) {
    let target = addDaysToDateKey(sourceDate, 1);
    if (isSundayDateKey(target)) target = addDaysToDateKey(target, 1);
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "duplicate_day",
        source_date: sourceDate,
        target_date: target,
      }),
    });
    if (res.ok) {
      await refreshAll();
      showToast(`Duplicated schedule to ${target}.`);
    }
  }

  // Pad leading blank cells for Monday-first monthly calendar
  const firstIso = getIsoWeekday(monthInfo.allDates[0]); // 1=Mon..7=Sun
  const leadingBlanks = firstIso - 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Calendar & Future Planning
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Inspect any day, plan ahead Monday–Saturday, reschedule blocks, and
            keep Sundays as rest days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-[var(--card)] border border-[var(--border-soft)] rounded-2xl p-1">
            {(["daily", "weekly", "monthly"] as CalendarView[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer",
                  view === v
                    ? "bg-[#87CEEB]/35 text-[var(--text-main)]"
                    : "text-[var(--text-secondary)]"
                )}
              >
                {v}
              </button>
            ))}
          </div>

          <Button size="sm" variant="secondary" onClick={() => shiftPeriod(-1)}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => shiftPeriod(1)}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Weekly View (Default Mon–Sat Active Days) */}
      {view === "weekly" ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {weekDates.map((dk, idx) => {
            const list = schedulesByDate.get(dk) ?? [];
            const active = selectedDate === dk;
            return (
              <Card
                key={dk}
                onClick={() => setSelectedDate(dk)}
                className={cn(
                  "p-3.5 cursor-pointer space-y-2.5",
                  active && "ring-2 ring-[#87CEEB]"
                )}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-[var(--text-main)]">
                      {WEEKDAY_SHORT_LABELS[idx + 1]}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {dk}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold rounded-full bg-[var(--muted)] px-2 py-0.5">
                    {list.length}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {list.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        "rounded-xl px-2.5 py-1.5 text-[11px] font-medium truncate",
                        item.status === "completed"
                          ? "bg-[var(--status-completed)]/60 text-[var(--status-completed-ink)]"
                          : item.status === "missed"
                          ? "bg-[var(--status-missed)]/60 text-[var(--status-missed-ink)]"
                          : item.status === "partially_completed"
                          ? "bg-[var(--status-partial)]/60 text-[var(--status-partial-ink)]"
                          : "bg-[var(--status-pending)]/45 text-[var(--status-pending-ink)]"
                      )}
                    >
                      {item.start_time
                        ? `${formatTimeDisplay(item.start_time, clockFormat)} `
                        : ""}
                      {item.title_snapshot}
                    </div>
                  ))}
                  {list.length > 6 ? (
                    <p className="text-[10px] text-[var(--text-secondary)] pl-1">
                      +{list.length - 6} more
                    </p>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}

      {/* Monthly Grid View */}
      {view === "monthly" ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base text-[var(--text-main)]">
              {monthKey}
            </h2>
            <span className="text-xs text-[var(--text-secondary)]">
              Mon–Sun grid · Sundays marked Rest Day
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold text-[var(--text-secondary)]">
            {[1, 2, 3, 4, 5, 6, 7].map((wd) => (
              <div key={wd}>{WEEKDAY_SHORT_LABELS[wd]}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} />
            ))}
            {monthInfo.allDates.map((dk) => {
              const rest = isSundayDateKey(dk);
              const items = schedulesByDate.get(dk) ?? [];
              const done = items.filter((s) => s.status === "completed").length;
              const missed = items.filter((s) => s.status === "missed").length;
              const active = selectedDate === dk;

              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setSelectedDate(dk)}
                  className={cn(
                    "min-h-20 rounded-2xl border p-2 text-left flex flex-col justify-between transition cursor-pointer",
                    rest
                      ? "bg-[var(--status-rest)]/75 border-transparent text-[var(--status-rest-ink)]"
                      : "bg-[var(--card)] border-[var(--border-soft)] hover:bg-[var(--muted)]",
                    active && "ring-2 ring-[#87CEEB]"
                  )}
                >
                  <span className="text-xs font-bold">{Number(dk.slice(-2))}</span>
                  {rest ? (
                    <span className="text-[10px] font-semibold uppercase tracking-wide">
                      Rest Day
                    </span>
                  ) : (
                    <div className="space-y-0.5 text-[10px]">
                      <p className="text-[var(--text-secondary)]">
                        {items.length} tasks
                      </p>
                      {done > 0 || missed > 0 ? (
                        <p className="font-semibold text-[var(--text-main)]">
                          ✓{done} ✕{missed}
                        </p>
                      ) : null}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </Card>
      ) : null}

      {/* Selected Day Inspector */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-base text-[var(--text-main)]">
              {WEEKDAY_FULL_LABELS[getIsoWeekday(selectedDate)]} · {selectedDate}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {isSundayDateKey(selectedDate)
                ? "Sunday is a dedicated rest day."
                : `${selectedSchedules.length} scheduled activities`}
            </p>
          </div>
          {!isSundayDateKey(selectedDate) ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => duplicateToNextDay(selectedDate)}
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicate to Next Working Day
            </Button>
          ) : null}
        </div>

        {isSundayDateKey(selectedDate) ? (
          <div className="rounded-2xl bg-[var(--status-rest)]/60 p-6 text-center text-sm font-medium text-[var(--status-rest-ink)]">
            {REST_DAY_MESSAGE}
          </div>
        ) : selectedSchedules.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
            No activities scheduled for {selectedDate}.
          </p>
        ) : (
          <div className="space-y-2.5">
            {selectedSchedules.map((s) => {
              const lock = getTaskLockStatus(s, todayDateKey, nowMinutes);
              return (
              <div
                key={s.id}
                className="rounded-2xl border border-[var(--border-soft)] p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[var(--text-main)]">
                      {s.title_snapshot}
                    </span>
                    <StatusBadge
                      status={s.status}
                      completionPct={s.completion?.completion_pct}
                    />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {s.start_time
                      ? `${formatTimeDisplay(s.start_time, clockFormat)} – ${formatTimeDisplay(
                          s.end_time,
                          clockFormat
                        )}`
                      : "To-Do"}{" "}
                    · {s.category_name_snapshot}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {lock.canInteract ? (
                    <>
                      <Button
                        size="sm"
                        variant="softGreen"
                        onClick={() =>
                          setModalTarget({ schedule: s, mode: "complete" })
                        }
                      >
                        <Check className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="softYellow"
                        onClick={() =>
                          setModalTarget({ schedule: s, mode: "partial" })
                        }
                      >
                        <PieChart className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="softPink"
                        onClick={() =>
                          setModalTarget({ schedule: s, mode: "missed" })
                        }
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setModalTarget({ schedule: s, mode: "reschedule" })
                        }
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                      <Lock className="w-3 h-3" />
                      {lock.reason === "not_started_yet" ? "Upcoming" : "Locked"}
                    </span>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}
      </Card>

      <TaskActionModals
        key={`${modalTarget?.schedule.id ?? "none"}-${modalTarget?.mode ?? "none"}`}
        schedule={modalTarget?.schedule ?? null}
        mode={modalTarget?.mode ?? null}
        onClose={() => setModalTarget(null)}
      />
    </div>
  );
}
