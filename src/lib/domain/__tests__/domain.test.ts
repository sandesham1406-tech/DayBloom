import { describe, expect, it } from "vitest";
import type { ActivitySchedule, MissedActivityReason, NotificationPreferences } from "@/types/daybloom";
import {
  assertNotSunday,
  filterMonToSatDates,
  filterMonToSatWeekdays,
  getMonToSatWeekDates,
  getMonthWorkingAndRestDates,
  isSundayDateKey,
  REST_DAY_MESSAGE,
} from "../sunday";
import {
  formatTimeDisplay,
  timeStringToMinutes,
  zonedDateTimeToUtcIso,
} from "../timezone";
import {
  calculateDurationMinutes,
  classifyActivityTiming,
  detectScheduleOverlaps,
  findCurrentAndNextActivity,
  getTaskLockStatus,
} from "../schedule";
import { calculateDailyProductivity } from "../scoring";
import {
  buildMonthlyAnalytics,
  buildWeeklyAnalytics,
  buildYearlyAnalytics,
  generateRuleBasedInsights,
  getHeatmapTier,
} from "../analytics";
import { getMorningQuoteForDate } from "../quotes";
import {
  formatWhatsAppReminderText,
  isWithinQuietHours,
  planReminderJobsForSchedule,
} from "../reminders";
import { INITIAL_PRELOADED_ACTIVITIES } from "../seed";
import { buildCsvReport, buildPdfReportBytes } from "../exports";

function makeSchedule(overrides: Partial<ActivitySchedule>): ActivitySchedule {
  return {
    id: overrides.id ?? "sched-1",
    user_id: "user-1",
    activity_id: "act-1",
    category_id: "cat-1",
    scheduled_date: "2026-12-14", // Monday
    title_snapshot: "Morning Walk",
    description_snapshot: null,
    category_name_snapshot: "Health & Fitness",
    category_color_snapshot: "#B8E6C1",
    category_icon_snapshot: "Footprints",
    mode: "timetable",
    start_time: "05:50:00",
    end_time: "06:40:00",
    is_milestone: false,
    crosses_midnight: false,
    duration_minutes: 50,
    priority: "high",
    is_mandatory: true,
    is_excluded: false,
    reminder_enabled: true,
    reminder_offsets_min: [15],
    notes: null,
    status: "pending",
    sort_order: 1,
    ...overrides,
  };
}

describe("Sunday Rest-Day Enforcement", () => {
  it("identifies Sunday accurately and excludes it from working days", () => {
    // 2026-12-20 is a Sunday; 2026-12-14..2026-12-19 is Mon..Sat
    expect(isSundayDateKey("2026-12-20")).toBe(true);
    expect(isSundayDateKey("2026-12-19")).toBe(false);
    expect(() => assertNotSunday("2026-12-20", "scheduling")).toThrow(/rest day/i);

    expect(filterMonToSatWeekdays([0, 1, 2, 3, 4, 5, 6, 7])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(filterMonToSatDates(["2026-12-19", "2026-12-20", "2026-12-21"])).toEqual([
      "2026-12-19",
      "2026-12-21",
    ]);

    const week = getMonToSatWeekDates("2026-12-20");
    expect(week).toHaveLength(6);
    expect(week[0]).toBe("2026-12-14");
    expect(week[5]).toBe("2026-12-19");
    expect(REST_DAY_MESSAGE).toContain("Sunday is yours");
  });

  it("excludes Sunday from daily productivity calculation", () => {
    const res = calculateDailyProductivity({
      dateKey: "2026-12-20",
      schedules: [makeSchedule({ scheduled_date: "2026-12-20" })],
      todayDateKey: "2026-12-20",
      nowMinutes: 600,
      timezone: "Asia/Kolkata",
    });
    expect(res).toBeNull();
  });
});

describe("Timezone, Durations & Overlap Detection", () => {
  it("handles 12h/24h parsing and DST-safe UTC conversion", () => {
    expect(timeStringToMinutes("05:50 AM")).toBe(350);
    expect(timeStringToMinutes("12:00 AM")).toBe(0);
    expect(timeStringToMinutes("09:00 PM")).toBe(1260);
    expect(formatTimeDisplay("17:30:00", "12h")).toBe("05:30 PM");
    expect(formatTimeDisplay("17:30:00", "24h")).toBe("17:30");

    // Asia/Kolkata is UTC+05:30 -> 05:30 IST = 00:00 UTC
    const iso = zonedDateTimeToUtcIso("2026-12-14", "05:30:00", "Asia/Kolkata");
    expect(iso).toBe("2026-12-14T00:00:00.000Z");
  });

  it("calculates durations including milestones and midnight boundary", () => {
    expect(calculateDurationMinutes("05:30:00", "05:30:00", true)).toEqual({
      durationMinutes: 0,
      crossesMidnight: false,
    });
    expect(calculateDurationMinutes("21:00:00", "00:00:00", false)).toEqual({
      durationMinutes: 180,
      crossesMidnight: false,
    });
    expect(calculateDurationMinutes("22:30:00", "01:00:00", false)).toEqual({
      durationMinutes: 150,
      crossesMidnight: true,
    });
  });

  it("validates initial preloaded routine has 13 items, preserves gaps, and has zero unintended overlaps", () => {
    expect(INITIAL_PRELOADED_ACTIVITIES).toHaveLength(13);
    const overlaps = detectScheduleOverlaps(
      INITIAL_PRELOADED_ACTIVITIES.map((item, idx) => ({
        id: `seed-${idx}`,
        title: item.title,
        startTime: item.startTime,
        endTime: item.endTime,
        isMilestone: item.isMilestone,
        allowOverlap: false,
        repeatDays: item.repeatDays,
      }))
    );
    expect(overlaps).toHaveLength(0);
  });

  it("detects overlapping activities while respecting allowOverlap", () => {
    const overlaps = detectScheduleOverlaps([
      { id: "1", title: "Class A", startTime: "08:00:00", endTime: "09:30:00", allowOverlap: false },
      { id: "2", title: "Class B", startTime: "09:00:00", endTime: "10:00:00", allowOverlap: false },
    ]);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0].overlapMinutes).toBe(30);
    expect(overlaps[0].allowed).toBe(false);
  });
});

describe("Daily Productivity Scoring & Current/Next Detection", () => {
  it("does not penalize future pending tasks and includes partial percentages accurately", () => {
    const schedules = [
      makeSchedule({
        id: "1",
        title_snapshot: "Morning Walk",
        start_time: "05:50:00",
        end_time: "06:40:00",
        duration_minutes: 50,
        status: "completed",
      }),
      makeSchedule({
        id: "2",
        title_snapshot: "Class 1",
        start_time: "08:00:00",
        end_time: "09:00:00",
        duration_minutes: 60,
        status: "partially_completed",
        completion: {
          id: "c2",
          user_id: "user-1",
          schedule_id: "2",
          activity_id: "a2",
          scheduled_date: "2026-12-14",
          status: "partially_completed",
          completion_pct: 50,
          completed_portion: "First 30m",
          remaining_portion: "Last 30m",
          notes: null,
          actual_duration_minutes: 30,
          completed_at: null,
        },
      }),
      makeSchedule({
        id: "3",
        title_snapshot: "Subject 1 Study",
        start_time: "17:30:00",
        end_time: "19:30:00",
        duration_minutes: 120,
        status: "pending",
      }),
    ];

    // Current time 10:00 AM (600 mins) -> Subject 1 Study is in the future!
    const snap = calculateDailyProductivity({
      dateKey: "2026-12-14",
      schedules,
      todayDateKey: "2026-12-14",
      nowMinutes: 600,
      timezone: "Asia/Kolkata",
      usePriorityWeights: false,
    });

    // (1 + 0.5) / 2 = 75% (future task not penalized!)
    expect(snap?.current_pct).toBe(75);
    expect(snap?.completed_count).toBe(1);
    expect(snap?.partial_count).toBe(1);
    expect(snap?.pending_count).toBe(1);

    const nav = findCurrentAndNextActivity(schedules, "2026-12-14", 600);
    expect(nav.next?.id).toBe("3");
    expect(nav.minutesUntilNext).toBe(17 * 60 + 30 - 600);
    expect(classifyActivityTiming(schedules[2], "2026-12-14", 600).state).toBe("upcoming");
  });
});

describe("Weekly & Monthly Analytics, Insights & Exports", () => {
  it("computes Mon-Sat weekly analytics, written report, and monthly heatmap excluding Sunday", () => {
    const mon = makeSchedule({
      id: "m1",
      scheduled_date: "2026-12-14",
      status: "completed",
      category_name_snapshot: "Health & Fitness",
    });
    const tue = makeSchedule({
      id: "t1",
      scheduled_date: "2026-12-15",
      title_snapshot: "Subject 1 Study",
      category_name_snapshot: "Subject 1",
      start_time: "17:30:00",
      end_time: "19:30:00",
      duration_minutes: 120,
      status: "missed",
    });
    const reasons: MissedActivityReason[] = [
      {
        id: "r1",
        user_id: "user-1",
        schedule_id: "t1",
        completion_id: null,
        activity_id: "a1",
        scheduled_date: "2026-12-15",
        scheduled_start: "17:30:00",
        scheduled_end: "19:30:00",
        reason_category: "Health or fatigue",
        written_explanation: "Felt exhausted after clinical posting",
        rescheduled: false,
        rescheduled_to_date: null,
        recorded_at: "2026-12-15T15:00:00.000Z",
      },
    ];

    const weekly = buildWeeklyAnalytics("2026-12-16", [mon, tue], reasons, {
      todayDateKey: "2026-12-16",
      nowMinutes: 900,
      timezone: "Asia/Kolkata",
    });

    expect(weekly.points).toHaveLength(6); // Mon..Sat only
    expect(weekly.points[0].pct).toBe(100);
    expect(weekly.points[1].pct).toBe(0);
    expect(weekly.points[1].missedDetails[0].reasonCategory).toBe("Health or fatigue");
    expect(weekly.writtenReport).toHaveLength(10);
    expect(weekly.missedReasonStats[0].percentage).toBe(100);

    const insights = generateRuleBasedInsights({ weekly, schedules: [mon, tue] });
    expect(insights.length).toBeGreaterThan(0);

    const monthly = buildMonthlyAnalytics("2026-12", [mon, tue], reasons, {
      todayDateKey: "2026-12-16",
      nowMinutes: 900,
      timezone: "Asia/Kolkata",
    });
    const monthDates = getMonthWorkingAndRestDates("2026-12");
    expect(monthly.chartPoints).toHaveLength(monthDates.workingDates.length);
    expect(monthly.heatmapCells.filter((c) => c.isRestDay)).toHaveLength(
      monthDates.sundayDates.length
    );
    expect(getHeatmapTier(null, true).label).toBe("REST DAY");
    expect(getHeatmapTier(90, false).tier).toBe("81-100");

    const csv = buildCsvReport([mon, tue], reasons);
    expect(csv).toContain("Health or fatigue");

    const pdfBytes = buildPdfReportBytes({
      title: "Weekly Report",
      dateRangeLabel: "2026-12-14 to 2026-12-19",
      userName: "Bhondhuu",
      productivityPct: weekly.averagePct,
      schedules: [mon, tue],
      reasons,
      weekly,
    });
    expect(pdfBytes.byteLength).toBeGreaterThan(500);
  });
});

describe("WhatsApp Reminder Planning & Quiet Hours", () => {
  const prefs: NotificationPreferences = {
    id: "np-1",
    user_id: "user-1",
    whatsapp_enabled: true,
    in_app_enabled: true,
    browser_enabled: false,
    default_offsets_min: [15],
    quiet_hours_enabled: true,
    quiet_hours_start: "22:30:00",
    quiet_hours_end: "05:15:00",
    overdue_nudge_enabled: true,
    daily_summary_enabled: true,
    daily_summary_time: "21:30:00",
    whatsapp_template_name: "daybloom_activity_reminder",
    whatsapp_template_language: "en",
  };

  it("handles overnight quiet hours and suppresses Sunday reminders", () => {
    expect(isWithinQuietHours(23 * 60, "22:30:00", "05:15:00")).toBe(true);
    expect(isWithinQuietHours(4 * 60, "22:30:00", "05:15:00")).toBe(true);
    expect(isWithinQuietHours(6 * 60, "22:30:00", "05:15:00")).toBe(false);

    const sundayJobs = planReminderJobsForSchedule({
      schedule: makeSchedule({ scheduled_date: "2026-12-20" }),
      prefs,
      timezone: "Asia/Kolkata",
    });
    expect(sundayJobs).toHaveLength(0);

    const mondayJobs = planReminderJobsForSchedule({
      schedule: makeSchedule({ scheduled_date: "2026-12-14", start_time: "05:50:00" }),
      prefs,
      timezone: "Asia/Kolkata",
    });
    expect(mondayJobs).toHaveLength(2); // whatsapp + in_app
    expect(formatWhatsAppReminderText({
      title: "Morning Walk",
      startTime: "05:50:00",
      offsetMinutes: 15,
    })).toContain("starts in 15 minutes");
  });

  it("enforces 30-min buffer unlock/lock windows and Mon-Sat morning quotes", () => {
    const wakeUp = makeSchedule({
      id: "wake",
      title_snapshot: "Wake Up",
      start_time: "05:30:00",
      end_time: "05:30:00",
      is_milestone: true,
      duration_minutes: 0,
      scheduled_date: "2026-12-14",
    });
    // Before 05:30 (05:15 = 315m) -> locked
    expect(getTaskLockStatus(wakeUp, "2026-12-14", 315).reason).toBe("not_started_yet");
    // At 05:45 (345m) -> unlocked inside 30m buffer
    expect(getTaskLockStatus(wakeUp, "2026-12-14", 345).canInteract).toBe(true);
    // At 06:01 (361m) -> buffer expired, auto-missed
    const expiredWake = getTaskLockStatus(wakeUp, "2026-12-14", 361);
    expect(expiredWake.reason).toBe("buffer_expired");
    expect(expiredWake.shouldAutoMarkMissed).toBe(true);

    // Clinical Postings 10:00-13:00 -> locks after 13:30 (810m)
    const clinical = makeSchedule({
      id: "clin",
      title_snapshot: "Clinical Postings",
      start_time: "10:00:00",
      end_time: "13:00:00",
      duration_minutes: 180,
      scheduled_date: "2026-12-14",
    });
    expect(getTaskLockStatus(clinical, "2026-12-14", 805).canInteract).toBe(true);
    expect(getTaskLockStatus(clinical, "2026-12-14", 815).shouldAutoMarkMissed).toBe(true);

    // Yearly analytics + Mon-Sat morning quote
    const yearly = buildYearlyAnalytics("2026", [wakeUp], [], {
      todayDateKey: "2026-12-16",
      nowMinutes: 900,
      timezone: "Asia/Kolkata",
    });
    expect(yearly.months).toHaveLength(12);
    expect(getMorningQuoteForDate("2026-12-14")).toBeTruthy();
    expect(getMorningQuoteForDate("2026-12-20")).toBeNull(); // Sunday excluded
  });
});
