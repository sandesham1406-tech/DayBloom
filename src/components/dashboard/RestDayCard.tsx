"use client";

import React from "react";
import Link from "next/link";
import { BarChart3, CalendarDays, Heart, Sparkles } from "lucide-react";
import { REST_DAY_MESSAGE } from "@/lib/domain/sunday";
import { Card } from "@/components/ui/primitives";

export function RestDayCard({
  userName,
  dateDisplay,
  timeDisplay,
}: {
  userName: string;
  dateDisplay: string;
  timeDisplay: string;
}) {
  return (
    <Card className="p-8 sm:p-10 bg-gradient-to-br from-[#E7DDF9] via-[#EFF9FF] to-[#FCE4EF] dark:from-[#2c2246] dark:via-[#1d2c42] dark:to-[#3f2238] border-none">
      <div className="max-w-2xl mx-auto text-center space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/75 dark:bg-white/10 px-4 py-1.5 text-xs font-semibold text-[var(--status-rest-ink)]">
          <Sparkles className="w-3.5 h-3.5" />
          Sunday · Dedicated Rest Day
        </div>

        <h1
          className="text-3xl sm:text-4xl font-bold text-[var(--text-main)]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Happy Sunday, {userName}
        </h1>

        <p className="text-base sm:text-lg font-medium text-[var(--text-main)]">
          {REST_DAY_MESSAGE}
        </p>

        <p className="text-xs text-[var(--text-secondary)]">
          {dateDisplay} · {timeDisplay} · No scheduled tasks, no reminders, and no
          productivity tracking today.
        </p>

        <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/analytics/weekly"
            className="inline-flex items-center gap-2 rounded-2xl bg-white/85 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-[var(--text-main)] shadow-xs hover:scale-[1.01] transition"
          >
            <BarChart3 className="w-4 h-4 text-[#5caed4]" />
            Reflect on Mon–Sat Week
          </Link>
          <Link
            href="/calendar"
            className="inline-flex items-center gap-2 rounded-2xl bg-white/85 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-[var(--text-main)] shadow-xs hover:scale-[1.01] transition"
          >
            <CalendarDays className="w-4 h-4 text-[#d86c97]" />
            Preview Next Week
          </Link>
        </div>

        <div className="pt-2 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
          <Heart className="w-3.5 h-3.5 text-[#F6B6D2] fill-[#F6B6D2]" />
          <span>Built with care so rest stays guilt-free.</span>
        </div>
      </div>
    </Card>
  );
}
