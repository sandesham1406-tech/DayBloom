"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Sparkles } from "lucide-react";
import { formatDurationLabel } from "@/lib/domain/schedule";
import {
  addDaysToDateKey,
  getMonToSatWeekDates,
  WEEKDAY_FULL_LABELS,
  WEEKDAY_SHORT_LABELS,
} from "@/lib/domain/sunday";
import { formatTimeDisplay, timeStringToMinutes } from "@/lib/domain/timezone";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { TaskActionModals } from "@/components/accountability/TaskActionModals";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { ActivitySchedule } from "@/types/daybloom";

export default function TimetablePage() {
  const {
    schedules,
    todayDateKey,
    settings,
    ensureScheduleWindow,
    refreshAll,
    showToast,
  } = useDayBloom();
  const clockFormat = settings?.clock_format ?? "12h";

  const [anchorDate, setAnchorDate] = useState(todayDateKey);
  const weekDates = useMemo(() => getMonToSatWeekDates(anchorDate), [anchorDate]);
  const [selectedDate, setSelectedDate] = useState(
    weekDates.includes(todayDateKey) ? todayDateKey : weekDates[0]
  );
  const [modalTarget, setModalTarget] = useState<{
    schedule: ActivitySchedule;
    mode: "complete" | "partial" | "missed" | "reschedule";
  } | null>(null);

  useEffect(() => {
    void ensureScheduleWindow(weekDates[0], weekDates[weekDates.length - 1]);
  }, [weekDates, ensureScheduleWindow]);

  const daySchedules = useMemo(
    () =>
      schedules
        .filter(
          (s) =>
            s.scheduled_date === selectedDate &&
            s.mode === "timetable" &&
            s.status !== "cancelled"
        )
        .sort((a, b) => {
          const am = timeStringToMinutes(a.start_time) ?? 9999;
          const bm = timeStringToMinutes(b.start_time) ?? 9999;
          return am - bm;
        }),
    [schedules, selectedDate]
  );

  // Detect natural unscheduled gaps between consecutive blocks
  const blocksWithGaps = useMemo(() => {
    const out: Array<
      | { kind: "item"; item: ActivitySchedule }
      | { kind: "gap"; startMin: number; endMin: number; minutes: number }
    > = [];

    for (let i = 0; i < daySchedules.length; i += 1) {
      const curr = daySchedules[i];
      if (i > 0) {
        const prev = daySchedules[i - 1];
        const prevStart = timeStringToMinutes(prev.start_time);
        const currStart = timeStringToMinutes(curr.start_time);
        if (prevStart !== null && currStart !== null) {
          const prevEnd = prevStart + (prev.duration_minutes || 0);
          if (currStart > prevEnd) {
            out.push({
              kind: "gap",
              startMin: prevEnd,
              endMin: currStart,
              minutes: currStart - prevEnd,
            });
          }
        }
      }
      out.push({ kind: "item", item: curr });
    }
    return out;
  }, [daySchedules]);

  async function duplicateToTomorrow() {
    const idx = weekDates.indexOf(selectedDate);
    const target = idx >= 0 && idx < 5 ? weekDates[idx + 1] : null;
    if (!target) {
      showToast("Pick Monday–Friday to copy onto the next working day.", "info");
      return;
    }
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "duplicate_day",
        source_date: selectedDate,
        target_date: target,
      }),
    });
    if (res.ok) {
      await refreshAll();
      showToast(`Copied timetable blocks to ${target}.`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Monday–Saturday Timetable
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Chronological time blocks with preserved gaps. Sunday stays
            completely unscheduled.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const prev = addDaysToDateKey(weekDates[0], -7);
              setAnchorDate(prev);
              setSelectedDate(prev);
            }}
          >
            <ChevronLeft className="w-4 h-4" />
            Prev Week
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const next = addDaysToDateKey(weekDates[0], 7);
              setAnchorDate(next);
              setSelectedDate(next);
            }}
          >
            Next Week
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Mon-Sat Day Tabs */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {weekDates.map((dk, i) => {
          const wd = i + 1;
          const count = schedules.filter(
            (s) => s.scheduled_date === dk && s.status !== "cancelled"
          ).length;
          return (
            <button
              key={dk}
              type="button"
              onClick={() => setSelectedDate(dk)}
              className={cn(
                "rounded-2xl border p-3 text-left transition cursor-pointer",
                selectedDate === dk
                  ? "bg-gradient-to-br from-[#EFF9FF] to-[#FCE4EF]/70 border-[#87CEEB] shadow-xs"
                  : "bg-[var(--card)] border-[var(--border-soft)] hover:bg-[var(--muted)]"
              )}
            >
              <p className="text-xs font-bold text-[var(--text-main)]">
                {WEEKDAY_SHORT_LABELS[wd]}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">{dk}</p>
              <p className="text-[10px] font-semibold text-[#4b9ec4] mt-1">
                {count} blocks
              </p>
            </button>
          );
        })}
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-base text-[var(--text-main)]">
              {
                WEEKDAY_FULL_LABELS[
                  weekDates.indexOf(selectedDate) + 1 || 1
                ]
              }{" "}
              · {selectedDate}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Total planned:{" "}
              {formatDurationLabel(
                daySchedules.reduce((a, s) => a + (s.duration_minutes || 0), 0)
              )}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={duplicateToTomorrow}>
            <Copy className="w-3.5 h-3.5" />
            Copy to Next Working Day
          </Button>
        </div>

        <div className="space-y-2.5">
          {blocksWithGaps.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-8 text-center">
              No timetable blocks on {selectedDate}.
            </p>
          ) : (
            blocksWithGaps.map((entry, idx) => {
              if (entry.kind === "gap") {
                return (
                  <div
                    key={`gap-${idx}`}
                    className="rounded-xl border border-dashed border-[var(--border-soft)] px-4 py-2 text-[11px] text-[var(--text-secondary)] flex items-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#87CEEB]" />
                    <span>
                      Unscheduled transition / free buffer:{" "}
                      <strong>{entry.minutes} minutes</strong> (preserved, never
                      counted as missed)
                    </span>
                  </div>
                );
              }
              const s = entry.item;
              return (
                <div
                  key={s.id}
                  onClick={() =>
                    setModalTarget({ schedule: s, mode: "reschedule" })
                  }
                  className="rounded-2xl border border-[var(--border-soft)] bg-[var(--card)] hover:bg-[var(--muted)]/50 p-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: s.category_color_snapshot }}
                    >
                      <CategoryIcon
                        name={s.category_icon_snapshot}
                        className="w-4 h-4 text-[#344054]"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-main)]">
                        {s.title_snapshot}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {formatTimeDisplay(s.start_time, clockFormat)}
                        {s.is_milestone
                          ? " · Milestone"
                          : ` – ${formatTimeDisplay(
                              s.end_time,
                              clockFormat
                            )} · ${formatDurationLabel(s.duration_minutes)}`}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    status={s.status}
                    completionPct={s.completion?.completion_pct}
                  />
                </div>
              );
            })
          )}
        </div>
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
