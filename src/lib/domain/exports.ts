import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { ActivitySchedule, MissedActivityReason } from "@/types/daybloom";
import type { MonthlyAnalyticsResult, WeeklyAnalyticsResult } from "./analytics";
import { formatTimeDisplay } from "./timezone";

export function buildCsvReport(
  schedules: ActivitySchedule[],
  reasons: MissedActivityReason[]
): string {
  const reasonMap = new Map(reasons.map((r) => [r.schedule_id, r]));
  const headers = [
    "Date",
    "Activity",
    "Category",
    "Mode",
    "Start Time",
    "End Time",
    "Duration (min)",
    "Priority",
    "Status",
    "Completion %",
    "Missed Reason Category",
    "Missed Explanation",
  ];

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = schedules.map((s) => {
    const reason = s.missed_reason ?? reasonMap.get(s.id);
    const completionPct =
      s.status === "completed"
        ? 100
        : s.status === "partially_completed"
        ? s.completion?.completion_pct ?? 50
        : 0;
    return [
      s.scheduled_date,
      s.title_snapshot,
      s.category_name_snapshot,
      s.mode,
      s.start_time ?? "",
      s.end_time ?? "",
      s.duration_minutes,
      s.priority,
      s.status,
      completionPct,
      reason?.reason_category ?? "",
      reason?.written_explanation ?? "",
    ]
      .map(escapeCsv)
      .join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}

export function buildPdfReportBytes(params: {
  title: string;
  dateRangeLabel: string;
  userName: string;
  productivityPct: number | null;
  schedules: ActivitySchedule[];
  reasons: MissedActivityReason[];
  weekly?: WeeklyAnalyticsResult;
  monthly?: MonthlyAnalyticsResult;
  clockFormat?: "12h" | "24h";
}): Uint8Array {
  const {
    title,
    dateRangeLabel,
    userName,
    productivityPct,
    schedules,
    reasons,
    weekly,
    monthly,
    clockFormat = "12h",
  } = params;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const reasonMap = new Map(reasons.map((r) => [r.schedule_id, r]));

  // Header Banner
  doc.setFillColor(239, 249, 255);
  doc.rect(0, 0, 595, 92, "F");
  doc.setTextColor(52, 64, 84);
  doc.setFontSize(20);
  doc.text(`DayBloom — ${title}`, 40, 42);
  doc.setFontSize(10);
  doc.setTextColor(130, 145, 165);
  doc.text(
    `Prepared for ${userName}  |  Range: ${dateRangeLabel}  |  Score: ${
      productivityPct !== null ? `${productivityPct}%` : "Rest / No Data"
    }`,
    40,
    64
  );
  doc.text("Sunday is preserved as a dedicated REST DAY.", 40, 79);

  let yPos = 114;

  // Daily Productivity Mini-Chart (for Weekly/Monthly PDF)
  const chartSource = weekly
    ? weekly.points.map((p) => ({ label: p.dayShort, pct: p.pct }))
    : monthly
    ? monthly.chartPoints.slice(-14).map((p) => ({ label: String(p.dayNumber), pct: p.pct }))
    : [];

  if (chartSource.length > 0) {
    doc.setFontSize(12);
    doc.setTextColor(52, 64, 84);
    doc.text("Productivity Trend", 40, yPos);
    yPos += 14;

    const chartLeft = 40;
    const chartWidth = 515;
    const chartHeight = 70;
    doc.setDrawColor(226, 239, 248);
    doc.rect(chartLeft, yPos, chartWidth, chartHeight);

    const stepX = chartWidth / Math.max(1, chartSource.length - 1);
    let prevX: number | null = null;
    let prevY: number | null = null;

    chartSource.forEach((pt, idx) => {
      const x = chartLeft + (chartSource.length === 1 ? chartWidth / 2 : idx * stepX);
      doc.setFontSize(7);
      doc.setTextColor(130, 145, 165);
      doc.text(pt.label, x - 6, yPos + chartHeight + 12);
      if (pt.pct !== null) {
        const y = yPos + chartHeight - (pt.pct / 100) * (chartHeight - 18) - 8;
        if (prevX !== null && prevY !== null) {
          doc.setDrawColor(135, 206, 235);
          doc.setLineWidth(1.5);
          doc.line(prevX, prevY, x, y);
        }
        doc.setFillColor(246, 182, 210);
        doc.circle(x, y, 3, "F");
        doc.setTextColor(52, 64, 84);
        doc.text(`${pt.pct}%`, x - 8, y - 6);
        prevX = x;
        prevY = y;
      } else {
        prevX = null;
        prevY = null;
      }
    });

    yPos += chartHeight + 28;
  }

  // Category Breakdown
  const cats = weekly?.categoryStats ?? monthly?.categoryStats ?? [];
  if (cats.length > 0) {
    autoTable(doc, {
      startY: yPos,
      head: [["Category", "Planned", "Completed", "Partial", "Missed", "Completion %"]],
      body: cats.map((c) => [
        c.categoryName,
        String(c.plannedCount),
        String(c.completedCount),
        String(c.partialCount),
        String(c.missedCount),
        `${c.completionPct}%`,
      ]),
      styles: { fontSize: 8.5, cellPadding: 4 },
      headStyles: { fillColor: [135, 206, 235], textColor: [52, 64, 84] },
      margin: { left: 40, right: 40 },
    });
    yPos = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? yPos) + 18;
  }

  // Activities Table
  autoTable(doc, {
    startY: yPos,
    head: [["Date", "Activity", "Time", "Category", "Status", "Missed Reason"]],
    body: schedules.slice(0, 60).map((s) => {
      const r = s.missed_reason ?? reasonMap.get(s.id);
      return [
        s.scheduled_date,
        s.title_snapshot,
        s.start_time ? formatTimeDisplay(s.start_time, clockFormat) : "To-Do",
        s.category_name_snapshot,
        s.status.replace("_", " "),
        r ? `${r.reason_category}: ${r.written_explanation}` : "-",
      ];
    }),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [246, 182, 210], textColor: [52, 64, 84] },
    margin: { left: 40, right: 40 },
  });

  // Written Recommendations / Insights
  const recs =
    weekly?.writtenReport.map((q) => `${q.question} ${q.answer}`) ??
    monthly?.writtenReport.map((r) => `${r.title}: ${r.detail}`) ??
    [];

  if (recs.length > 0) {
    const afterTableY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? yPos) + 22;
    let recY = afterTableY > 740 ? (doc.addPage(), 48) : afterTableY;
    doc.setFontSize(12);
    doc.setTextColor(52, 64, 84);
    doc.text("Analysis & Recommendations", 40, recY);
    recY += 16;
    doc.setFontSize(8.5);
    for (const line of recs.slice(0, 10)) {
      const wrapped = doc.splitTextToSize(`• ${line}`, 515);
      if (recY + wrapped.length * 11 > 790) {
        doc.addPage();
        recY = 48;
      }
      doc.text(wrapped, 40, recY);
      recY += wrapped.length * 11 + 4;
    }
  }

  return new Uint8Array(doc.output("arraybuffer"));
}
