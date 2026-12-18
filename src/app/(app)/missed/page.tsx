"use client";

import React, { useMemo, useState } from "react";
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
import { Edit3, Filter } from "lucide-react";
import { buildMissedReasonStats } from "@/lib/domain/analytics";
import { formatTimeDisplay } from "@/lib/domain/timezone";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import {
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import {
  MISSED_REASON_CATEGORIES,
  type MissedActivityReason,
  type MissedReasonCategory,
} from "@/types/daybloom";

const BAR_COLORS = [
  "#F4A6B7",
  "#F6B6D2",
  "#87CEEB",
  "#B9E5FA",
  "#F8D98A",
  "#E7DDF9",
  "#B8E6C1",
  "#CBD5E1",
];

export default function MissedTasksPage() {
  const { missedReasons, schedules, settings, refreshAll, showToast } =
    useDayBloom();
  const clockFormat = settings?.clock_format ?? "12h";

  const [dateFilter, setDateFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [reasonFilter, setReasonFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [editingReason, setEditingReason] =
    useState<MissedActivityReason | null>(null);
  const [editCategory, setEditCategory] = useState<MissedReasonCategory>(
    "College work took longer"
  );
  const [editExplanation, setEditExplanation] = useState("");
  const [saving, setSaving] = useState(false);

  const scheduleMap = useMemo(
    () => new Map(schedules.map((s) => [s.id, s])),
    [schedules]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const r of missedReasons) {
      const s = scheduleMap.get(r.schedule_id);
      if (s?.category_name_snapshot) set.add(s.category_name_snapshot);
    }
    return Array.from(set).sort();
  }, [missedReasons, scheduleMap]);

  const filtered = useMemo(() => {
    return missedReasons.filter((r) => {
      const sched = scheduleMap.get(r.schedule_id);
      if (dateFilter && r.scheduled_date !== dateFilter) return false;
      if (monthFilter && !r.scheduled_date.startsWith(monthFilter)) return false;
      if (
        categoryFilter !== "all" &&
        sched?.category_name_snapshot !== categoryFilter
      ) {
        return false;
      }
      if (reasonFilter !== "all" && r.reason_category !== reasonFilter) {
        return false;
      }
      if (
        searchQuery.trim() &&
        !(sched?.title_snapshot ?? "")
          .toLowerCase()
          .includes(searchQuery.trim().toLowerCase()) &&
        !r.written_explanation
          .toLowerCase()
          .includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [
    missedReasons,
    scheduleMap,
    dateFilter,
    monthFilter,
    categoryFilter,
    reasonFilter,
    searchQuery,
  ]);

  const reasonStats = useMemo(() => buildMissedReasonStats(filtered), [filtered]);

  function openCorrection(r: MissedActivityReason) {
    setEditingReason(r);
    setEditCategory(r.reason_category);
    setEditExplanation(r.written_explanation);
  }

  async function saveCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!editingReason || editExplanation.trim().length < 3) return;
    setSaving(true);
    const res = await fetch("/api/missed-reasons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingReason.id,
        reason_category: editCategory,
        written_explanation: editExplanation.trim(),
      }),
    });
    setSaving(false);
    if (res.ok) {
      setEditingReason(null);
      await refreshAll();
      showToast("Updated missed reason (change logged in audit history).");
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error ?? "Failed to update reason.", "error");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Missed Tasks & Reflections
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Understand blockers gently using real database records and keep an
          editable audit-safe history.
        </p>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] mb-3">
          <Filter className="w-3.5 h-3.5" />
          Filter Reflections
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Input
            placeholder="Search activity or note..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            title="Filter by exact date"
          />
          <Input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            title="Filter by month"
          />
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Select
            value={reasonFilter}
            onChange={(e) => setReasonFilter(e.target.value)}
          >
            <option value="all">All Reasons</option>
            {MISSED_REASON_CATEGORIES.map((rc) => (
              <option key={rc} value={rc}>
                {rc}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {/* Reason Breakdown Chart */}
      <div className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6 space-y-3">
          <h2 className="font-semibold text-base text-[var(--text-main)]">
            Missed-Task Reason Distribution
          </h2>
          {reasonStats.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-12 text-center">
              No missed-activity records match these filters.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={reasonStats}
                  layout="vertical"
                  margin={{ top: 5, right: 24, left: 20, bottom: 5 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-soft)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                  />
                  <YAxis
                    type="category"
                    dataKey="reasonCategory"
                    width={140}
                    tick={{ fontSize: 11, fill: "var(--text-main)" }}
                  />
                  <Tooltip
                    formatter={(val) => [`${val}%`, "Share"]}
                  />
                  <Bar dataKey="percentage" radius={[0, 8, 8, 0]}>
                    {reasonStats.map((_, i) => (
                      <Cell
                        key={i}
                        fill={BAR_COLORS[i % BAR_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6 space-y-3">
          <h2 className="font-semibold text-base text-[var(--text-main)]">
            Reason Breakdown ({filtered.length} records)
          </h2>
          {reasonStats.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Zero missed tasks recorded.
            </p>
          ) : (
            <div className="space-y-2.5">
              {reasonStats.map((stat) => (
                <div key={stat.reasonCategory} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span>{stat.reasonCategory}</span>
                    <span>
                      {stat.percentage}% ({stat.count})
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F4A6B7]"
                      style={{ width: `${stat.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Chronological History */}
      <Card className="space-y-3">
        <h2 className="font-semibold text-base text-[var(--text-main)]">
          Chronological Reflection Log
        </h2>
        {filtered.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
            No missed activity records to display.
          </p>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((r) => {
              const sched = scheduleMap.get(r.schedule_id);
              return (
                <div
                  key={r.id}
                  className="rounded-2xl border border-[var(--border-soft)] bg-[var(--status-missed)]/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--text-main)]">
                        {sched?.title_snapshot ?? "Scheduled Activity"}
                      </span>
                      <span className="rounded-full bg-[var(--status-missed)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--status-missed-ink)]">
                        {r.reason_category}
                      </span>
                      {sched?.category_name_snapshot ? (
                        <span className="rounded-full bg-[var(--muted)] px-2 py-0.5 text-[10px] font-medium">
                          {sched.category_name_snapshot}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--text-main)]">
                      {r.written_explanation}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {r.scheduled_date}
                      {r.scheduled_start
                        ? ` · ${formatTimeDisplay(r.scheduled_start, clockFormat)}`
                        : ""}
                      {r.rescheduled && r.rescheduled_to_date
                        ? ` · Rescheduled to ${r.rescheduled_to_date}`
                        : ""}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openCorrection(r)}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Correct Record
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(editingReason)}
        onClose={() => setEditingReason(null)}
        title="Correct Missed-Task Reason"
        subtitle="Corrections are saved cleanly and recorded in the audit trail."
      >
        <form onSubmit={saveCorrection} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">
              Reason Category
            </label>
            <Select
              value={editCategory}
              onChange={(e) =>
                setEditCategory(e.target.value as MissedReasonCategory)
              }
            >
              {MISSED_REASON_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Explanation
            </label>
            <Textarea
              rows={3}
              required
              minLength={3}
              value={editExplanation}
              onChange={(e) => setEditExplanation(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditingReason(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Correction"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
