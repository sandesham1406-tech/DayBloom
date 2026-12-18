"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calculator, History, Scale } from "lucide-react";
import {
  calculateDailyProductivity,
  DEFAULT_PRIORITY_WEIGHTS,
} from "@/lib/domain/scoring";
import { isSundayDateKey, REST_DAY_MESSAGE } from "@/lib/domain/sunday";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import {
  Button,
  Card,
  Input,
  ProgressRing,
  StatusBadge,
} from "@/components/ui/primitives";

export default function DailyProgressPage() {
  const {
    profile,
    settings,
    schedules,
    history,
    todayDateKey,
    nowMinutes,
    ensureScheduleWindow,
    refreshAll,
    showToast,
  } = useDayBloom();

  const [selectedDate, setSelectedDate] = useState(todayDateKey);
  const timezone = profile?.timezone ?? "Asia/Kolkata";

  useEffect(() => {
    void ensureScheduleWindow(selectedDate, selectedDate);
  }, [selectedDate, ensureScheduleWindow]);

  const daySchedules = useMemo(
    () =>
      schedules.filter(
        (s) => s.scheduled_date === selectedDate && s.status !== "cancelled"
      ),
    [schedules, selectedDate]
  );

  const isRestDay = isSundayDateKey(selectedDate);
  const snapshot = useMemo(
    () =>
      calculateDailyProductivity({
        dateKey: selectedDate,
        schedules: daySchedules,
        todayDateKey,
        nowMinutes,
        timezone,
        usePriorityWeights: settings?.use_priority_weights ?? false,
        priorityWeights: settings?.priority_weights ?? DEFAULT_PRIORITY_WEIGHTS,
      }),
    [selectedDate, daySchedules, todayDateKey, nowMinutes, timezone, settings]
  );

  const dayHistory = useMemo(
    () => history.filter((h) => h.scheduled_date === selectedDate),
    [history, selectedDate]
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

  async function toggleExcludeOptional(scheduleId: string, isExcluded: boolean) {
    await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_exclude",
        schedule_id: scheduleId,
        is_excluded: isExcluded,
      }),
    });
    await refreshAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Daily Progress & Scoring
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Transparent calculation breakdown, optional priority weighting, and
            status change audit history.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-44"
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={togglePriorityWeights}
          >
            <Scale className="w-4 h-4" />
            {settings?.use_priority_weights
              ? "Weighted: ON"
              : "Equal Weights"}
          </Button>
        </div>
      </div>

      {isRestDay ? (
        <Card className="p-8 text-center bg-[var(--status-rest)]/65">
          <p className="text-base font-semibold text-[var(--status-rest-ink)]">
            {REST_DAY_MESSAGE}
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Sunday has no productivity score or denominator contribution.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid md:grid-cols-3 gap-4">
            <Card className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Current Progress
                </p>
                <p className="text-3xl font-bold text-[var(--text-main)] mt-1">
                  {snapshot?.current_pct ?? 0}%
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Earned {snapshot?.earned_weight ?? 0} /{" "}
                  {snapshot?.total_weight ?? 0} weight
                </p>
              </div>
              <ProgressRing percentage={snapshot?.current_pct ?? 0} />
            </Card>

            <Card>
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                <Calculator className="w-4 h-4 text-[#5ba8d6]" />
                Scoring Formula
              </div>
              <p className="text-xs text-[var(--text-main)] mt-2 leading-relaxed">
                <strong>Completion %</strong> = (Completed Weight + Partial
                Weight) ÷ Total Eligible Weight × 100
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-2">
                Upcoming future tasks do not count against current progress.
                Optional activities can be excluded below.
              </p>
            </Card>

            <Card>
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Time & Task Summary
              </p>
              <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                <div>
                  Completed: <strong>{snapshot?.completed_count ?? 0}</strong>
                </div>
                <div>
                  Partial: <strong>{snapshot?.partial_count ?? 0}</strong>
                </div>
                <div>
                  Missed: <strong>{snapshot?.missed_count ?? 0}</strong>
                </div>
                <div>
                  Pending: <strong>{snapshot?.pending_count ?? 0}</strong>
                </div>
                <div>
                  Planned: <strong>{snapshot?.planned_minutes ?? 0}m</strong>
                </div>
                <div>
                  Actual: <strong>{snapshot?.actual_minutes ?? 0}m</strong>
                </div>
              </div>
            </Card>
          </div>

          <Card className="space-y-3">
            <h2 className="font-semibold text-base text-[var(--text-main)]">
              Eligible & Optional Activities ({daySchedules.length})
            </h2>
            <div className="space-y-2">
              {daySchedules.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-[var(--border-soft)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[var(--text-main)]">
                      {s.title_snapshot}
                    </span>
                    <StatusBadge
                      status={s.status}
                      completionPct={s.completion?.completion_pct}
                    />
                    <span className="text-[var(--text-secondary)] capitalize">
                      · {s.priority} priority
                    </span>
                  </div>
                  {!s.is_mandatory ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        toggleExcludeOptional(s.id, !s.is_excluded)
                      }
                    >
                      {s.is_excluded
                        ? "Include in score"
                        : "Exclude optional"}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#d86c97]" />
              <h2 className="font-semibold text-base text-[var(--text-main)]">
                Activity Audit Trail ({dayHistory.length})
              </h2>
            </div>
            {dayHistory.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No status transitions logged for {selectedDate} yet.
              </p>
            ) : (
              <div className="space-y-2">
                {dayHistory.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl bg-[var(--muted)]/60 p-3 text-xs flex flex-wrap justify-between gap-2"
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
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
