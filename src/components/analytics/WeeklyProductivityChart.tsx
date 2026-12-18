"use client";

import React, { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, CheckCircle2, Sparkles } from "lucide-react";
import type { WeeklyDayPoint } from "@/lib/domain/analytics";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: WeeklyDayPoint;
  selectedDateKey?: string;
  onSelect: (pt: WeeklyDayPoint) => void;
}

function CustomTrendDot({
  cx,
  cy,
  payload,
  selectedDateKey,
  onSelect,
}: DotProps) {
  if (cx === undefined || cy === undefined || !payload || payload.pct === null) {
    return null;
  }
  const isSelected = selectedDateKey === payload.dateKey;

  return (
    <g
      onClick={() => onSelect(payload)}
      className="cursor-pointer"
      role="button"
      tabIndex={0}
      aria-label={`${payload.dayFull}: ${payload.pct}%`}
    >
      {isSelected ? (
        <circle
          cx={cx}
          cy={cy}
          r={12}
          fill={payload.pointColor}
          fillOpacity={0.22}
        />
      ) : null}
      <circle
        cx={cx}
        cy={cy}
        r={isSelected ? 7 : 6}
        fill={payload.pointColor}
        stroke="#FFFFFF"
        strokeWidth={2.5}
      />
      <text
        x={cx}
        y={cy - 13}
        textAnchor="middle"
        fill="var(--text-main)"
        fontSize={11}
        fontWeight={700}
      >
        {Math.round(payload.pct)}%
      </text>
    </g>
  );
}

export function WeeklyProductivityChart({
  points,
  title = "Daily Productivity Trend (Mon–Sat)",
  compact = false,
}: {
  points: WeeklyDayPoint[];
  title?: string;
  compact?: boolean;
}) {
  const defaultSelected =
    [...points].reverse().find((p) => p.pct !== null) ?? points[0];
  const [selected, setSelected] = useState<WeeklyDayPoint | null>(
    defaultSelected ?? null
  );

  const activeSelection =
    points.find((p) => p.dateKey === selected?.dateKey) ?? defaultSelected ?? null;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-base text-[var(--text-main)]">
            {title}
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Tap any day dot to inspect completed tasks, missed reasons, and category impact.
          </p>
        </div>
        <span className="rounded-full bg-[var(--status-rest)] px-3 py-1 text-[11px] font-semibold text-[var(--status-rest-ink)]">
          Sunday excluded (Rest Day)
        </span>
      </div>

      <div className={cn("w-full", compact ? "h-56" : "h-68")}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
            margin={{ top: 26, right: 20, left: -12, bottom: 6 }}
            onClick={(state) => {
              const payload = (
                state as unknown as {
                  activePayload?: Array<{ payload: WeeklyDayPoint }>;
                }
              )?.activePayload?.[0]?.payload;
              if (payload) setSelected(payload);
            }}
          >
            <CartesianGrid
              strokeDasharray="4 4"
              stroke="var(--border-soft)"
              vertical={false}
            />
            <XAxis
              dataKey="dayShort"
              tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
              axisLine={{ stroke: "var(--border-soft)" }}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const pt = payload[0].payload as WeeklyDayPoint;
                return (
                  <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] shadow-lg p-3 text-xs space-y-1">
                    <p className="font-bold text-[var(--text-main)]">
                      {pt.dayFull} ({pt.dateKey})
                    </p>
                    <p className="font-semibold" style={{ color: pt.pointColor }}>
                      {pt.pct !== null ? `${pt.pct}% productive` : "No scored tasks yet"}
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      Done: {pt.completedCount} · Partial: {pt.partialCount} · Missed:{" "}
                      {pt.missedCount}
                    </p>
                  </div>
                );
              }}
            />
            <Line
              type="monotone"
              dataKey="pct"
              stroke="#87CEEB"
              strokeWidth={3}
              connectNulls={false}
              dot={(props) => (
                <CustomTrendDot
                  key={props.payload?.dateKey ?? props.index}
                  cx={props.cx}
                  cy={props.cy}
                  payload={props.payload as WeeklyDayPoint}
                  selectedDateKey={activeSelection?.dateKey}
                  onSelect={(pt) => setSelected(pt)}
                />
              )}
              activeDot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Quick day selector pills for effortless mobile tap */}
      <div className="flex flex-wrap gap-1.5">
        {points.map((pt) => (
          <button
            key={pt.dateKey}
            type="button"
            onClick={() => setSelected(pt)}
            className={cn(
              "px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer",
              activeSelection?.dateKey === pt.dateKey
                ? "bg-[#87CEEB]/30 border-[#87CEEB] text-[var(--text-main)]"
                : "bg-[var(--muted)]/60 border-[var(--border-soft)] text-[var(--text-secondary)]"
            )}
          >
            {pt.dayShort}: {pt.pct !== null ? `${Math.round(pt.pct)}%` : "—"}
          </button>
        ))}
      </div>

      {/* Interactive Day Breakdown Panel */}
      {activeSelection ? (
        <div className="rounded-2xl bg-[var(--muted)]/60 border border-[var(--border-soft)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[var(--text-main)]">
                {activeSelection.dayFull} · {activeSelection.dateKey}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {activeSelection.pct !== null
                  ? `${activeSelection.pct}% productivity (${activeSelection.completedCount} completed, ${activeSelection.partialCount} partial, ${activeSelection.missedCount} missed)`
                  : "No completed or ended tasks recorded on this day yet."}
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-[var(--card)] p-3 border border-[var(--border-soft)]">
              <p className="font-semibold text-[var(--status-completed-ink)] flex items-center gap-1.5 mb-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Completed ({activeSelection.completedTitles.length})
              </p>
              {activeSelection.completedTitles.length === 0 ? (
                <p className="text-[var(--text-secondary)]">None logged yet</p>
              ) : (
                <ul className="space-y-1 text-[var(--text-main)]">
                  {activeSelection.completedTitles.slice(0, 5).map((t, i) => (
                    <li key={i} className="truncate">
                      • {t}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl bg-[var(--card)] p-3 border border-[var(--border-soft)]">
              <p className="font-semibold text-[var(--status-missed-ink)] flex items-center gap-1.5 mb-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                Missed & Why ({activeSelection.missedDetails.length})
              </p>
              {activeSelection.missedDetails.length === 0 ? (
                <p className="text-[var(--text-secondary)]">No missed tasks</p>
              ) : (
                <ul className="space-y-1.5">
                  {activeSelection.missedDetails.map((m, i) => (
                    <li key={i}>
                      <p className="font-medium text-[var(--text-main)]">{m.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {m.reasonCategory}: {m.explanation}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl bg-[var(--card)] p-3 border border-[var(--border-soft)]">
              <p className="font-semibold text-[var(--text-main)] flex items-center gap-1.5 mb-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#F6B6D2]" />
                Categories Impacting Score
              </p>
              {activeSelection.dragCategories.length === 0 ? (
                <p className="text-[var(--text-secondary)]">
                  No categories lowered this day&apos;s score.
                </p>
              ) : (
                <ul className="space-y-1">
                  {activeSelection.dragCategories.map((c) => (
                    <li
                      key={c.categoryName}
                      className="flex items-center justify-between"
                    >
                      <span className="text-[var(--text-main)]">{c.categoryName}</span>
                      <span className="font-semibold text-[var(--status-missed-ink)]">
                        {c.completionPct}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
