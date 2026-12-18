import { buildMonthlyAnalytics, buildWeeklyAnalytics } from "@/lib/domain/analytics";
import { buildCsvReport, buildPdfReportBytes } from "@/lib/domain/exports";
import { calculateDailyProductivity, DEFAULT_PRIORITY_WEIGHTS } from "@/lib/domain/scoring";
import { getMonToSatWeekDates, getMonthWorkingAndRestDates } from "@/lib/domain/sunday";
import { getNowMinutesInTimezone, getTodayDateKey } from "@/lib/domain/timezone";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import type { ActivitySchedule, MissedActivityReason, PriorityWeights } from "@/types/daybloom";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "csv" ? "csv" : "pdf";
  const scope = searchParams.get("scope") || "weekly";
  const dateParam = searchParams.get("date");

  const [{ data: profile }, { data: settings }] = await Promise.all([
    auth.supabase
      .from("user_profiles")
      .select("full_name, timezone")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    auth.supabase
      .from("user_settings")
      .select("clock_format, use_priority_weights, priority_weights")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
  ]);

  const timezone = profile?.timezone ?? "Asia/Kolkata";
  const userName = profile?.full_name ?? "Bhondhuu";
  const clockFormat =
    (settings?.clock_format as "12h" | "24h" | undefined) ?? "12h";
  const today = getTodayDateKey(timezone);
  const nowMinutes = getNowMinutesInTimezone(timezone);
  const anchorDate = dateParam || today;

  let start = anchorDate;
  let end = anchorDate;
  let title = "Daily Report";
  let monthKey = anchorDate.slice(0, 7);

  if (scope === "weekly") {
    const weekDates = getMonToSatWeekDates(anchorDate);
    start = weekDates[0];
    end = weekDates[weekDates.length - 1];
    title = "Weekly Analytics Report";
  } else if (scope === "monthly") {
    monthKey = anchorDate.slice(0, 7);
    const { allDates } = getMonthWorkingAndRestDates(monthKey);
    start = allDates[0];
    end = allDates[allDates.length - 1];
    title = `Monthly Analytics Report (${monthKey})`;
  }

  const [schedRes, compRes, reasonRes] = await Promise.all([
    auth.supabase
      .from("activity_schedules")
      .select("*")
      .eq("user_id", auth.user.id)
      .gte("scheduled_date", start)
      .lte("scheduled_date", end)
      .order("scheduled_date", { ascending: true })
      .order("sort_order", { ascending: true }),
    auth.supabase
      .from("activity_completions")
      .select("*")
      .eq("user_id", auth.user.id)
      .gte("scheduled_date", start)
      .lte("scheduled_date", end),
    auth.supabase
      .from("missed_activity_reasons")
      .select("*")
      .eq("user_id", auth.user.id)
      .gte("scheduled_date", start)
      .lte("scheduled_date", end),
  ]);

  const compMap = new Map(
    (compRes.data ?? []).map((c: { schedule_id: string }) => [c.schedule_id, c])
  );
  const reasonList = (reasonRes.data ?? []) as MissedActivityReason[];
  const reasonMap = new Map(reasonList.map((r) => [r.schedule_id, r]));
  const schedules = ((schedRes.data ?? []) as ActivitySchedule[]).map((s) => ({
    ...s,
    completion: (compMap.get(s.id) as ActivitySchedule["completion"]) ?? null,
    missed_reason: reasonMap.get(s.id) ?? null,
  }));

  if (format === "csv") {
    const csv = buildCsvReport(schedules, reasonList);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="daybloom-${scope}-${start}.csv"`,
      },
    });
  }

  const ctx = {
    todayDateKey: today,
    nowMinutes,
    timezone,
    usePriorityWeights: Boolean(settings?.use_priority_weights),
    priorityWeights:
      (settings?.priority_weights as PriorityWeights | undefined) ??
      DEFAULT_PRIORITY_WEIGHTS,
  };

  const weekly =
    scope === "weekly"
      ? buildWeeklyAnalytics(anchorDate, schedules, reasonList, ctx)
      : undefined;
  const monthly =
    scope === "monthly"
      ? buildMonthlyAnalytics(monthKey, schedules, reasonList, ctx)
      : undefined;
  const dailySnap =
    scope === "daily"
      ? calculateDailyProductivity({
          dateKey: anchorDate,
          schedules,
          ...ctx,
        })
      : null;

  const pdfBytes = buildPdfReportBytes({
    title,
    dateRangeLabel: start === end ? start : `${start} to ${end}`,
    userName,
    productivityPct:
      weekly?.averagePct ?? monthly?.averagePct ?? dailySnap?.current_pct ?? null,
    schedules,
    reasons: reasonList,
    weekly,
    monthly,
    clockFormat,
  });

  return new Response(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="daybloom-${scope}-${start}.pdf"`,
    },
  });
}
