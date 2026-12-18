"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Copy,
  Edit3,
  GripVertical,
  Layers,
  ListTodo,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { calculateDurationMinutes, formatDurationLabel } from "@/lib/domain/schedule";
import {
  ACTIVE_WEEKDAYS,
  WEEKDAY_FULL_LABELS,
  WEEKDAY_SHORT_LABELS,
} from "@/lib/domain/sunday";
import { formatTimeDisplay } from "@/lib/domain/timezone";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import {
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { Activity, PriorityLevel, RoutineMode } from "@/types/daybloom";

export default function RoutinePage() {
  const {
    activities,
    categories,
    templates,
    settings,
    refreshAll,
    showToast,
  } = useDayBloom();

  const clockFormat = settings?.clock_format ?? "12h";
  const [activeMode, setActiveMode] = useState<RoutineMode>(
    settings?.default_routine_mode ?? "timetable"
  );
  const [selectedDayFilter, setSelectedDayFilter] = useState<number | "all">(
    "all"
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);
  const [routineTab, setRoutineTab] = useState<"activities" | "templates">(
    "activities"
  );
  const [templateNameModal, setTemplateNameModal] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);

  // Activity form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string>(
    categories[0]?.id ?? ""
  );
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("09:00");
  const [isMilestone, setIsMilestone] = useState(false);
  const [priority, setPriority] = useState<PriorityLevel>("medium");
  const [repeatDays, setRepeatDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [dueDate, setDueDate] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState("30");
  const [isMandatory, setIsMandatory] = useState(true);
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderOffsets, setReminderOffsets] = useState<number[]>([15]);
  const [customOffset, setCustomOffset] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filteredActivities = useMemo(() => {
    return activities
      .filter((a) => a.mode === activeMode)
      .filter((a) =>
        selectedDayFilter === "all"
          ? true
          : a.repeat_days.includes(selectedDayFilter)
      )
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [activities, activeMode, selectedDayFilter]);

  function openNewModal() {
    setEditingActivity(null);
    setTitle("");
    setDescription("");
    setCategoryId(categories[0]?.id ?? "");
    setStartTime("08:00");
    setEndTime("09:00");
    setIsMilestone(false);
    setPriority("medium");
    setRepeatDays([1, 2, 3, 4, 5, 6]);
    setDueDate("");
    setEstimatedMinutes("30");
    setIsMandatory(true);
    setAllowOverlap(false);
    setReminderEnabled(true);
    setReminderOffsets([15]);
    setNotes("");
    setFormError(null);
    setEditorOpen(true);
  }

  function openEditModal(act: Activity) {
    setEditingActivity(act);
    setTitle(act.title);
    setDescription(act.description ?? "");
    setCategoryId(act.category_id ?? categories[0]?.id ?? "");
    setStartTime(act.start_time?.slice(0, 5) ?? "08:00");
    setEndTime(act.end_time?.slice(0, 5) ?? "09:00");
    setIsMilestone(act.is_milestone);
    setPriority(act.priority);
    setRepeatDays(act.repeat_days);
    setDueDate(act.due_date ?? "");
    setEstimatedMinutes(String(act.estimated_minutes ?? 30));
    setIsMandatory(act.is_mandatory);
    setAllowOverlap(act.allow_overlap);
    setReminderEnabled(act.reminder_enabled);
    setReminderOffsets(act.reminder_offsets_min ?? [15]);
    setNotes(act.notes ?? "");
    setFormError(null);
    setEditorOpen(true);
  }

  async function handleSaveActivity(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      category_id: categoryId || null,
      mode: activeMode,
      start_time: activeMode === "timetable" ? `${startTime}:00` : null,
      end_time:
        activeMode === "timetable"
          ? isMilestone
            ? `${startTime}:00`
            : `${endTime}:00`
          : null,
      is_milestone: activeMode === "timetable" ? isMilestone : false,
      priority,
      repeat_days: repeatDays,
      due_date: activeMode === "todo" && dueDate ? dueDate : null,
      estimated_minutes:
        activeMode === "todo" ? Number(estimatedMinutes || 30) : null,
      is_mandatory: isMandatory,
      allow_overlap: allowOverlap,
      reminder_enabled: reminderEnabled,
      reminder_offsets_min: reminderOffsets,
      notes: notes.trim() || null,
    };

    const res = editingActivity
      ? await fetch(`/api/activities/${editingActivity.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      : await fetch("/api/activities", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

    const json = await res.json().catch(() => ({}));
    setSaving(false);

    if (!res.ok) {
      setFormError(json.error ?? "Failed to save activity.");
      return;
    }

    setEditorOpen(false);
    await refreshAll();
    showToast(
      editingActivity
        ? `Updated "${title}" across upcoming days.`
        : `Added "${title}" to your routine.`
    );
  }

  async function handleDuplicate(act: Activity) {
    const res = await fetch("/api/activities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `${act.title} (Copy)`,
        description: act.description,
        category_id: act.category_id,
        mode: act.mode,
        start_time: act.start_time,
        end_time: act.end_time,
        is_milestone: act.is_milestone,
        priority: act.priority,
        repeat_days: act.repeat_days,
        due_date: act.due_date,
        estimated_minutes: act.estimated_minutes,
        is_mandatory: act.is_mandatory,
        allow_overlap: true,
        reminder_enabled: act.reminder_enabled,
        reminder_offsets_min: act.reminder_offsets_min,
        notes: act.notes,
      }),
    });
    if (res.ok) {
      await refreshAll();
      showToast(`Duplicated "${act.title}".`);
    }
  }

  async function handleDelete(act: Activity) {
    const res = await fetch(`/api/activities/${act.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setDeleteTarget(null);
      await refreshAll();
      showToast(
        `Deleted "${act.title}" from upcoming schedule (past history preserved).`,
        "info"
      );
    } else {
      showToast("Could not delete activity.", "error");
    }
  }

  async function handleReorder(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    const list = [...filteredActivities];
    const fromIdx = list.findIndex((a) => a.id === sourceId);
    const toIdx = list.findIndex((a) => a.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);

    await Promise.all(
      list.map((item, idx) =>
        fetch(`/api/activities/${item.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sort_order: idx + 1,
            syncPendingFutureSchedules: true,
          }),
        })
      )
    );
    await refreshAll();
    showToast("Reordered routine activities.");
  }

  async function handleTemplateAction(
    action: "activate" | "deactivate" | "duplicate",
    id: string
  ) {
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, id, applyToRoutine: action === "activate" }),
    });
    if (res.ok) {
      await refreshAll();
      showToast(
        action === "activate"
          ? "Template activated! Your upcoming Mon–Sat timetable has been updated."
          : action === "duplicate"
          ? "Template duplicated."
          : "Template deactivated."
      );
    }
  }

  async function handleSaveCurrentTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTemplateName.trim()) return;
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_current",
        name: newTemplateName.trim(),
      }),
    });
    if (res.ok) {
      setTemplateNameModal(false);
      setNewTemplateName("");
      await refreshAll();
      showToast("Saved current routine as a reusable template!");
    }
  }

  async function handleSwitchDefaultMode(nextMode: RoutineMode) {
    setActiveMode(nextMode);
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ default_routine_mode: nextMode }),
    });
  }

  function toggleWeekday(day: number) {
    setRepeatDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  }

  function toggleOffset(mins: number) {
    setReminderOffsets((prev) =>
      prev.includes(mins)
        ? prev.filter((m) => m !== mins)
        : [...prev, mins].sort((a, b) => b - a)
    );
  }

  const previewDuration = calculateDurationMinutes(
    `${startTime}:00`,
    isMilestone ? `${startTime}:00` : `${endTime}:00`,
    isMilestone
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            My Routine Builder
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Customize every activity, time block, reminder, or switch between
            Timetable and Simple To-Do modes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTemplateNameModal(true)}
          >
            <Layers className="w-4 h-4" />
            Save as Template
          </Button>
          <Button size="sm" onClick={openNewModal}>
            <Plus className="w-4 h-4" />
            Add {activeMode === "timetable" ? "Activity" : "To-Do Task"}
          </Button>
        </div>
      </div>

      {/* Mode Switcher + Section Tabs */}
      <Card className="p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 bg-[var(--muted)] p-1 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => setRoutineTab("activities")}
              className={cn(
                "px-4 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer",
                routineTab === "activities"
                  ? "bg-[var(--card)] text-[var(--text-main)] shadow-2xs"
                  : "text-[var(--text-secondary)]"
              )}
            >
              My Activities ({filteredActivities.length})
            </button>
            <button
              type="button"
              onClick={() => setRoutineTab("templates")}
              className={cn(
                "px-4 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer",
                routineTab === "templates"
                  ? "bg-[var(--card)] text-[var(--text-main)] shadow-2xs"
                  : "text-[var(--text-secondary)]"
              )}
            >
              Routine Templates ({templates.length})
            </button>
          </div>

          <div className="flex items-center gap-2 bg-[var(--muted)] p-1 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => handleSwitchDefaultMode("timetable")}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5",
                activeMode === "timetable"
                  ? "bg-[var(--card)] text-[var(--text-main)] shadow-2xs"
                  : "text-[var(--text-secondary)]"
              )}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#5ba8d6]" />
              Timetable
            </button>
            <button
              type="button"
              onClick={() => handleSwitchDefaultMode("todo")}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5",
                activeMode === "todo"
                  ? "bg-[var(--card)] text-[var(--text-main)] shadow-2xs"
                  : "text-[var(--text-secondary)]"
              )}
            >
              <ListTodo className="w-3.5 h-3.5 text-[#d86c97]" />
              Simple To-Do
            </button>
          </div>
        </div>

        {/* Mon-Sat Weekday Filter */}
        {routineTab === "activities" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDayFilter("all")}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-semibold cursor-pointer border",
                selectedDayFilter === "all"
                  ? "bg-[#FCE4EF] border-[#F6B6D2] text-[#5e2340]"
                  : "border-[var(--border-soft)] text-[var(--text-secondary)]"
              )}
            >
              All Mon–Sat
            </button>
            {ACTIVE_WEEKDAYS.map((wd) => (
              <button
                key={wd}
                type="button"
                onClick={() => setSelectedDayFilter(wd)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-semibold cursor-pointer border",
                  selectedDayFilter === wd
                    ? "bg-[#FCE4EF] border-[#F6B6D2] text-[#5e2340]"
                    : "border-[var(--border-soft)] text-[var(--text-secondary)]"
                )}
              >
                {WEEKDAY_SHORT_LABELS[wd]}
              </button>
            ))}
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--status-rest)] text-[var(--status-rest-ink)]">
              Sun: Rest Day
            </span>
          </div>
        ) : null}
      </Card>

      {/* Activity List with Drag-and-Drop Reordering */}
      {routineTab === "activities" ? (
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-base text-[var(--text-main)]">
            {activeMode === "timetable"
              ? "Scheduled Timetable Blocks"
              : "Simple To-Do Tasks"}{" "}
            ({filteredActivities.length})
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Drag rows or use arrows to reorder · Gaps are preserved automatically
          </p>
        </div>

        {filteredActivities.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              No {activeMode === "timetable" ? "timetable activities" : "to-do tasks"}{" "}
              matching this filter yet.
            </p>
            <Button size="sm" onClick={openNewModal}>
              <Plus className="w-4 h-4" />
              Create First {activeMode === "timetable" ? "Activity" : "Task"}
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredActivities.map((act, idx) => {
              const cat = act.category_id
                ? categoryMap.get(act.category_id)
                : undefined;
              return (
                <div
                  key={act.id}
                  draggable
                  onDragStart={() => setDragId(act.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragId) void handleReorder(dragId, act.id);
                    setDragId(null);
                  }}
                  className="rounded-2xl border border-[var(--border-soft)] bg-[var(--card)] hover:bg-[var(--muted)]/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-1 text-[var(--text-secondary)] cursor-grab hidden sm:block">
                      <GripVertical className="w-4 h-4" />
                    </div>
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: cat?.color ?? "#B9E5FA" }}
                    >
                      <CategoryIcon
                        name={cat?.icon ?? "Sparkles"}
                        className="w-4 h-4 text-[#344054]"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-sm text-[var(--text-main)]">
                          {act.title}
                        </h3>
                        <span className="rounded-full bg-[var(--muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                          {cat?.name ?? "Personal Tasks"}
                        </span>
                        <span className="rounded-full bg-[#FCE4EF] px-2 py-0.5 text-[10px] font-semibold text-[#5e2340] capitalize">
                          {act.priority}
                        </span>
                        {!act.is_mandatory ? (
                          <span className="rounded-full bg-[var(--status-rest)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-rest-ink)]">
                            Optional
                          </span>
                        ) : null}
                      </div>

                      <p className="text-xs text-[var(--text-secondary)]">
                        {act.mode === "timetable" && act.start_time
                          ? `${formatTimeDisplay(act.start_time, clockFormat)}${
                              act.is_milestone
                                ? " · Milestone"
                                : ` – ${formatTimeDisplay(
                                    act.end_time,
                                    clockFormat
                                  )} (${formatDurationLabel(
                                    act.duration_minutes
                                  )})`
                            }`
                          : `Est. ${act.estimated_minutes ?? 30}m${
                              act.due_date ? ` · Due ${act.due_date}` : ""
                            }`}{" "}
                        · Days:{" "}
                        {act.repeat_days
                          .map((d) => WEEKDAY_SHORT_LABELS[d])
                          .join(", ")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === 0}
                      onClick={() =>
                        handleReorder(act.id, filteredActivities[idx - 1].id)
                      }
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === filteredActivities.length - 1}
                      onClick={() =>
                        handleReorder(act.id, filteredActivities[idx + 1].id)
                      }
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openEditModal(act)}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDuplicate(act)}
                      title="Duplicate activity"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(act)}
                      title="Delete activity"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#c84e69]" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
      ) : null}

      {/* Routine Templates Section */}
      {routineTab === "templates" ? (
      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold text-base text-[var(--text-main)]">
            Routine Templates
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Switch between College Day, Exam Prep, Clinical Posting, Light Study,
            or Recovery presets — historical analytics stay preserved.
          </p>
        </div>

        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className={cn(
                "rounded-2xl border p-4 flex flex-col justify-between gap-3",
                tpl.is_active
                  ? "border-[#87CEEB] bg-[#EFF9FF]/70 dark:bg-sky-950/20"
                  : "border-[var(--border-soft)] bg-[var(--card)]"
              )}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm text-[var(--text-main)]">
                    {tpl.name}
                  </h3>
                  {tpl.is_active ? (
                    <span className="rounded-full bg-[var(--status-completed)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--status-completed-ink)]">
                      Active
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {tpl.description}
                </p>
                <p className="text-[11px] font-medium text-[var(--text-main)]">
                  {tpl.items?.length ?? 0} blocks · {tpl.mode} mode
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {tpl.is_active ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleTemplateAction("deactivate", tpl.id)}
                  >
                    Deactivate
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => handleTemplateAction("activate", tpl.id)}
                  >
                    Activate & Apply
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleTemplateAction("duplicate", tpl.id)}
                >
                  <Copy className="w-3.5 h-3.5" />
                  Duplicate
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
      ) : null}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.title ?? ""}"?`}
        subtitle="Past records remain intact, while upcoming schedules for this activity will be removed."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setDeleteTarget(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => deleteTarget && void handleDelete(deleteTarget)}
          >
            <Trash2 className="w-4 h-4" />
            Confirm Delete
          </Button>
        </div>
      </Modal>

      {/* Activity Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={
          editingActivity
            ? `Edit: ${editingActivity.title}`
            : `New ${activeMode === "timetable" ? "Timetable Activity" : "To-Do Task"}`
        }
        subtitle="Changes apply to upcoming Monday–Saturday schedules while keeping past records accurate."
        maxWidth="max-w-xl"
      >
        {formError ? (
          <div className="mb-4 flex items-center gap-2 rounded-2xl bg-[var(--status-missed)]/70 px-3.5 py-2.5 text-xs font-medium text-[var(--status-missed-ink)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        ) : null}

        <form onSubmit={handleSaveActivity} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">
                Activity Name *
              </label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Morning Walk"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <Select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Priority</label>
              <Select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </Select>
            </div>
          </div>

          {activeMode === "timetable" ? (
            <div className="space-y-3 rounded-2xl bg-[var(--muted)]/60 p-3.5">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isMilestone}
                  onChange={(e) => setIsMilestone(e.target.checked)}
                  className="rounded accent-[#87CEEB]"
                />
                Zero-duration milestone (e.g. Wake Up or Bedtime)
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Start Time
                  </label>
                  <Input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                {!isMilestone ? (
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      End Time
                    </label>
                    <Input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>

              <p className="text-[11px] text-[var(--text-secondary)]">
                Calculated duration:{" "}
                <strong>
                  {formatDurationLabel(previewDuration.durationMinutes)}
                </strong>
                {previewDuration.crossesMidnight ? " (crosses midnight)" : ""}
              </p>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowOverlap}
                  onChange={(e) => setAllowOverlap(e.target.checked)}
                  className="rounded accent-[#87CEEB]"
                />
                Allow intentional overlap with other blocks
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Due Date (Mon–Sat)
                </label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Estimated Minutes
                </label>
                <Input
                  type="number"
                  min={5}
                  max={720}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Repeat Days (Monday–Saturday; Sunday is always Rest Day)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVE_WEEKDAYS.map((wd) => (
                <button
                  key={wd}
                  type="button"
                  onClick={() => toggleWeekday(wd)}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer",
                    repeatDays.includes(wd)
                      ? "bg-[#87CEEB]/35 border-[#87CEEB] text-[var(--text-main)]"
                      : "border-[var(--border-soft)] text-[var(--text-secondary)]"
                  )}
                >
                  {WEEKDAY_FULL_LABELS[wd]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="rounded accent-[#87CEEB]"
              />
              Enable reminders for this activity
            </label>
            {reminderEnabled ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {[30, 15, 5, 0].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleOffset(m)}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer",
                      reminderOffsets.includes(m)
                        ? "bg-[#FCE4EF] border-[#F6B6D2] text-[#5e2340]"
                        : "border-[var(--border-soft)] text-[var(--text-secondary)]"
                    )}
                  >
                    {m === 0 ? "At start time" : `${m}m before`}
                  </button>
                ))}
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    min={1}
                    max={180}
                    placeholder="Custom min"
                    value={customOffset}
                    onChange={(e) => setCustomOffset(e.target.value)}
                    className="w-24 h-7 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const val = Number(customOffset);
                      if (val > 0 && val <= 180) {
                        toggleOffset(val);
                        setCustomOffset("");
                      }
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isMandatory}
              onChange={(e) => setIsMandatory(e.target.checked)}
              className="rounded accent-[#87CEEB]"
            />
            Mandatory activity (uncheck for optional rest/flex blocks)
          </label>

          <div>
            <label className="block text-xs font-semibold mb-1">Notes</label>
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Helpful reminder or study notes..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditorOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Activity"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Save Template Modal */}
      <Modal
        open={templateNameModal}
        onClose={() => setTemplateNameModal(false)}
        title="Save Routine as Template"
        subtitle="Capture your current activities as a reusable preset."
      >
        <form onSubmit={handleSaveCurrentTemplate} className="space-y-4">
          <Input
            required
            value={newTemplateName}
            onChange={(e) => setNewTemplateName(e.target.value)}
            placeholder="e.g. Final Exam Sprint"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setTemplateNameModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save Template</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
