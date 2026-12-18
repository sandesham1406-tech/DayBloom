"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  Check,
  Clock,
  Lock,
  PieChart,
  XCircle,
} from "lucide-react";
import { isSundayDateKey } from "@/lib/domain/sunday";
import { formatTimeDisplay } from "@/lib/domain/timezone";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import {
  Button,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import {
  MISSED_REASON_CATEGORIES,
  type ActivitySchedule,
  type MissedReasonCategory,
} from "@/types/daybloom";

export function TaskActionModals({
  schedule,
  mode,
  onClose,
}: {
  schedule: ActivitySchedule | null;
  mode: "complete" | "partial" | "missed" | "reschedule" | null;
  onClose: () => void;
}) {
  const { updateCompletion, refreshAll, showToast, settings, todayDateKey } =
    useDayBloom();
  const clockFormat = settings?.clock_format ?? "12h";

  const [actualMinutes, setActualMinutes] = useState(
    String(schedule?.duration_minutes ?? "")
  );
  const [partialPct, setPartialPct] = useState(50);
  const [completedPortion, setCompletedPortion] = useState("");
  const [remainingPortion, setRemainingPortion] = useState("");
  const [partialNotes, setPartialNotes] = useState("");

  const [reasonCategory, setReasonCategory] = useState<MissedReasonCategory>(
    "College work took longer"
  );
  const [explanation, setExplanation] = useState("");
  const [rescheduleAfterMiss, setRescheduleAfterMiss] = useState(false);

  const [targetDate, setTargetDate] = useState(
    schedule?.scheduled_date ?? todayDateKey
  );
  const [newStartTime, setNewStartTime] = useState(
    schedule?.start_time?.slice(0, 5) ?? "09:00"
  );
  const [newEndTime, setNewEndTime] = useState(
    schedule?.end_time?.slice(0, 5) ?? "10:00"
  );
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!schedule || !mode) return null;

  async function handleComplete(e: React.FormEvent) {
    e.preventDefault();
    if (!schedule) return;
    setSubmitting(true);
    const ok = await updateCompletion({
      schedule_id: schedule.id,
      status: "completed",
      actual_duration_minutes: actualMinutes ? Number(actualMinutes) : null,
    });
    setSubmitting(false);
    if (ok) {
      showToast(
        `"${schedule.title_snapshot}" confirmed as Completed and locked.`
      );
      onClose();
    }
  }

  async function handlePartial(e: React.FormEvent) {
    e.preventDefault();
    if (!schedule) return;
    setSubmitting(true);
    const ok = await updateCompletion({
      schedule_id: schedule.id,
      status: "partially_completed",
      completion_pct: partialPct,
      completed_portion: completedPortion.trim() || null,
      remaining_portion: remainingPortion.trim() || null,
      notes: partialNotes.trim() || null,
    });
    setSubmitting(false);
    if (ok) {
      showToast(
        `Confirmed ${partialPct}% partial progress on "${schedule.title_snapshot}" (locked).`
      );
      onClose();
    }
  }

  async function handleMissed(e: React.FormEvent) {
    e.preventDefault();
    if (!schedule) return;
    if (explanation.trim().length < 3) {
      setLocalError(
        "Please write a brief explanation (at least 3 characters) before confirming."
      );
      return;
    }
    if (rescheduleAfterMiss && isSundayDateKey(targetDate)) {
      setLocalError("Sunday is a rest day — please choose Monday–Saturday.");
      return;
    }
    setLocalError(null);
    setSubmitting(true);
    const ok = await updateCompletion({
      schedule_id: schedule.id,
      status: "missed",
      reason_category: reasonCategory,
      written_explanation: explanation.trim(),
      rescheduled: rescheduleAfterMiss,
      rescheduled_to_date: rescheduleAfterMiss ? targetDate : null,
    });
    if (ok && rescheduleAfterMiss) {
      await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reschedule",
          schedule_id: schedule.id,
          target_date: targetDate,
        }),
      });
      await refreshAll();
    }
    setSubmitting(false);
    if (ok) {
      showToast(
        `Confirmed missed reflection for "${schedule.title_snapshot}" (locked).`,
        "info"
      );
      onClose();
    }
  }

  async function handleReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!schedule) return;
    if (isSundayDateKey(targetDate)) {
      setLocalError("Sunday is a dedicated rest day. Please pick Monday–Saturday.");
      return;
    }
    setLocalError(null);
    setSubmitting(true);
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reschedule",
        schedule_id: schedule.id,
        target_date: targetDate,
        start_time: schedule.mode === "timetable" ? `${newStartTime}:00` : null,
        end_time: schedule.mode === "timetable" ? `${newEndTime}:00` : null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (!res.ok) {
      setLocalError(json.error ?? "Failed to reschedule activity.");
      return;
    }
    await refreshAll();
    showToast(`Rescheduled "${schedule.title_snapshot}" to ${targetDate}.`);
    onClose();
  }

  return (
    <Modal
      open={Boolean(schedule && mode)}
      onClose={onClose}
      title={
        mode === "complete"
          ? `Confirm Done: ${schedule.title_snapshot}`
          : mode === "partial"
          ? `Confirm Partial: ${schedule.title_snapshot}`
          : mode === "missed"
          ? `Confirm Missed: ${schedule.title_snapshot}`
          : `Reschedule: ${schedule.title_snapshot}`
      }
      subtitle={`${schedule.scheduled_date} · ${
        schedule.start_time
          ? `${formatTimeDisplay(schedule.start_time, clockFormat)} – ${formatTimeDisplay(
              schedule.end_time,
              clockFormat
            )}`
          : "Flexible To-Do"
      }`}
    >
      {localError ? (
        <div className="mb-4 flex items-center gap-2 rounded-2xl bg-[var(--status-missed)]/75 px-3.5 py-2.5 text-xs font-medium text-[var(--status-missed-ink)]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{localError}</span>
        </div>
      ) : null}

      {mode !== "reschedule" ? (
        <div className="mb-4 flex items-start gap-2 rounded-2xl bg-[#FCE4EF]/80 dark:bg-pink-950/30 border border-[#F6B6D2] px-3.5 py-2.5 text-xs text-[#6d1f42] dark:text-pink-200">
          <Lock className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Confirmation notice:</strong> Once you confirm this choice,
            the task will be locked and cannot be changed later.
          </span>
        </div>
      ) : null}

      {mode === "complete" && (
        <form onSubmit={handleComplete} className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">
            Are you sure you want to mark <strong>{schedule.title_snapshot}</strong>{" "}
            as <strong>Completed</strong>?
          </p>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
              Actual duration spent (minutes, optional)
            </label>
            <Input
              type="number"
              min={0}
              max={1440}
              value={actualMinutes}
              onChange={(e) => setActualMinutes(e.target.value)}
              placeholder="e.g. 50"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="softGreen" disabled={submitting}>
              <Check className="w-4 h-4" />
              {submitting ? "Locking..." : "Confirm & Lock Done"}
            </Button>
          </div>
        </form>
      )}

      {mode === "partial" && (
        <form onSubmit={handlePartial} className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
              <span className="flex items-center gap-1.5 text-[var(--text-main)]">
                <PieChart className="w-4 h-4 text-[#d69c18]" />
                Completion percentage
              </span>
              <span className="text-sm font-bold text-[var(--text-main)]">
                {partialPct}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              step={5}
              value={partialPct}
              onChange={(e) => setPartialPct(Number(e.target.value))}
              className="w-full accent-[#F6B6D2]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
              What portion was completed?
            </label>
            <Input
              value={completedPortion}
              onChange={(e) => setCompletedPortion(e.target.value)}
              placeholder="e.g. Revised 2 chapters out of 4"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
              What remains unfinished?
            </label>
            <Input
              value={remainingPortion}
              onChange={(e) => setRemainingPortion(e.target.value)}
              placeholder="e.g. Practice questions for Chapter 3 & 4"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
              Optional note
            </label>
            <Textarea
              rows={2}
              value={partialNotes}
              onChange={(e) => setPartialNotes(e.target.value)}
              placeholder="Any helpful context for tomorrow..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="softYellow" disabled={submitting}>
              {submitting ? "Locking..." : "Confirm & Lock Partial"}
            </Button>
          </div>
        </form>
      )}

      {mode === "missed" && (
        <form onSubmit={handleMissed} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
              Reason category *
            </label>
            <Select
              value={reasonCategory}
              onChange={(e) =>
                setReasonCategory(e.target.value as MissedReasonCategory)
              }
            >
              {MISSED_REASON_CATEGORIES.filter(
                (c) => c !== "Not updated within time window"
              ).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
              What happened? (Required) *
            </label>
            <Textarea
              rows={3}
              required
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Be kind and honest — this helps DayBloom spot patterns without judgment."
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-main)] cursor-pointer">
            <input
              type="checkbox"
              checked={rescheduleAfterMiss}
              onChange={(e) => setRescheduleAfterMiss(e.target.checked)}
              className="rounded accent-[#F6B6D2]"
            />
            Also reschedule this activity to another working day (Mon–Sat)
          </label>

          {rescheduleAfterMiss ? (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
                New working day (Sunday excluded)
              </label>
              <Input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Keep Unresolved
            </Button>
            <Button type="submit" variant="softPink" disabled={submitting}>
              <XCircle className="w-4 h-4" />
              {submitting ? "Locking..." : "Confirm & Lock Missed"}
            </Button>
          </div>
        </form>
      )}

      {mode === "reschedule" && (
        <form onSubmit={handleReschedule} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
              <CalendarClock className="w-3.5 h-3.5 inline mr-1" />
              Target date (Mon–Sat only)
            </label>
            <Input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>

          {schedule.mode === "timetable" ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
                  <Clock className="w-3.5 h-3.5 inline mr-1" />
                  Start time
                </label>
                <Input
                  type="time"
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
                  End time
                </label>
                <Input
                  type="time"
                  value={newEndTime}
                  onChange={(e) => setNewEndTime(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Moving..." : "Confirm Reschedule"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
