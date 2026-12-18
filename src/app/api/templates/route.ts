import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateDurationMinutes } from "@/lib/domain/schedule";
import { addDaysToDateKey, filterMonToSatWeekdays } from "@/lib/domain/sunday";
import { getTodayDateKey } from "@/lib/domain/timezone";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import { materializeSchedulesForDates } from "@/lib/server/schedules";
import type { RoutineTemplateItem } from "@/types/daybloom";

const templateActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("activate"),
    id: z.string().uuid(),
    applyToRoutine: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("deactivate"),
    id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("duplicate"),
    id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("save_current"),
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(300).optional(),
  }),
]);

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const { data, error } = await auth.supabase
    .from("routine_templates")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ templates: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = templateActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid template payload" },
      { status: 400 }
    );
  }

  const input = parsed.data;

  if (input.action === "deactivate") {
    const { data, error } = await auth.supabase
      .from("routine_templates")
      .update({ is_active: false })
      .eq("id", input.id)
      .eq("user_id", auth.user.id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ template: data });
  }

  if (input.action === "duplicate") {
    const { data: source } = await auth.supabase
      .from("routine_templates")
      .select("*")
      .eq("id", input.id)
      .eq("user_id", auth.user.id)
      .single();
    if (!source) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }
    const key = `${source.template_key}-copy-${Date.now()}`;
    const { data: copy, error } = await auth.supabase
      .from("routine_templates")
      .insert({
        user_id: auth.user.id,
        name: `${source.name} (Copy)`,
        description: source.description,
        template_key: key,
        mode: source.mode,
        is_active: false,
        is_system_default: false,
        items: source.items,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ template: copy }, { status: 201 });
  }

  if (input.action === "save_current") {
    const [actsRes, catsRes] = await Promise.all([
      auth.supabase
        .from("activities")
        .select("*")
        .eq("user_id", auth.user.id)
        .eq("is_archived", false)
        .order("sort_order", { ascending: true }),
      auth.supabase.from("categories").select("*").eq("user_id", auth.user.id),
    ]);
    const catSlugMap = new Map(
      (catsRes.data ?? []).map((c: { id: string; slug: string }) => [c.id, c.slug])
    );

    const items: RoutineTemplateItem[] = (actsRes.data ?? []).map((a) => ({
      title: a.title,
      description: a.description ?? undefined,
      categorySlug: catSlugMap.get(a.category_id) ?? "personal-tasks",
      mode: a.mode,
      startTime: a.start_time,
      endTime: a.end_time,
      isMilestone: a.is_milestone,
      priority: a.priority,
      repeatDays: a.repeat_days,
      isMandatory: a.is_mandatory,
      reminderOffsetsMin: a.reminder_offsets_min,
      notes: a.notes ?? undefined,
    }));

    const templateKey =
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") +
      "-" +
      Date.now();

    const { data: created, error } = await auth.supabase
      .from("routine_templates")
      .insert({
        user_id: auth.user.id,
        name: input.name,
        description: input.description ?? "Custom saved routine template",
        template_key: templateKey,
        mode: "timetable",
        is_active: false,
        is_system_default: false,
        items,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ template: created }, { status: 201 });
  }

  // Activate template and optionally apply items to active routine
  const { data: tpl } = await auth.supabase
    .from("routine_templates")
    .select("*")
    .eq("id", input.id)
    .eq("user_id", auth.user.id)
    .single();
  if (!tpl) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  await auth.supabase
    .from("routine_templates")
    .update({ is_active: false })
    .eq("user_id", auth.user.id);

  await auth.supabase
    .from("routine_templates")
    .update({ is_active: true })
    .eq("id", tpl.id)
    .eq("user_id", auth.user.id);

  if (input.applyToRoutine) {
    const [{ data: categories }, { data: routine }, { data: profile }] =
      await Promise.all([
        auth.supabase.from("categories").select("*").eq("user_id", auth.user.id),
        auth.supabase
          .from("routines")
          .select("id")
          .eq("user_id", auth.user.id)
          .eq("is_active", true)
          .limit(1)
          .maybeSingle(),
        auth.supabase
          .from("user_profiles")
          .select("timezone")
          .eq("user_id", auth.user.id)
          .maybeSingle(),
      ]);

    const catBySlug = new Map(
      (categories ?? []).map((c: { id: string; slug: string }) => [c.slug, c.id])
    );

    const tz = profile?.timezone ?? "Asia/Kolkata";
    const today = getTodayDateKey(tz);

    // Archive current template activities & clear pending future schedules (never past history!)
    await auth.supabase
      .from("activities")
      .update({ is_archived: true })
      .eq("user_id", auth.user.id)
      .eq("is_archived", false);

    await auth.supabase
      .from("activity_schedules")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("status", "pending")
      .gte("scheduled_date", today);

    const items = (tpl.items ?? []) as RoutineTemplateItem[];
    if (items.length > 0) {
      const rows = items.map((item, idx) => {
        const { durationMinutes, crossesMidnight } =
          item.mode === "timetable"
            ? calculateDurationMinutes(
                item.startTime,
                item.endTime,
                Boolean(item.isMilestone)
              )
            : { durationMinutes: 30, crossesMidnight: false };

        return {
          user_id: auth.user.id,
          routine_id: routine?.id ?? null,
          category_id: catBySlug.get(item.categorySlug) ?? null,
          title: item.title,
          description: item.description ?? null,
          mode: item.mode,
          start_time: item.startTime,
          end_time: item.endTime,
          is_milestone: Boolean(item.isMilestone),
          crosses_midnight: crossesMidnight,
          duration_minutes: durationMinutes,
          priority: item.priority,
          repeat_days: filterMonToSatWeekdays(item.repeatDays),
          repeat_frequency: "weekly",
          is_mandatory: item.isMandatory,
          allow_overlap: false,
          reminder_enabled: true,
          reminder_offsets_min: item.reminderOffsetsMin ?? [15],
          notes: item.notes ?? null,
          sort_order: idx + 1,
          is_archived: false,
        };
      });

      await auth.supabase.from("activities").insert(rows);
    }

    const dates = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(today, i));
    await materializeSchedulesForDates(auth.supabase, auth.user.id, dates, tz);
  }

  return NextResponse.json({ ok: true, template: tpl });
}
