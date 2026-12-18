import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/server/auth";

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  preferred_language: z.string().trim().min(2).max(16).optional(),
  preferred_reminder_channel: z.enum(["whatsapp", "in_app", "both"]).optional(),
  whatsapp_country_code: z.string().trim().min(1).max(6).optional(),
  whatsapp_number: z.string().trim().max(20).nullable().optional(),
  dha_label: z.string().trim().min(1).max(40).optional(),
  avatar_url: z.string().url().nullable().optional(),
  date_format: z.enum(["DD MMM YYYY", "YYYY-MM-DD", "MM/DD/YYYY"]).optional(),
  clock_format: z.enum(["12h", "24h"]).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  default_routine_mode: z.enum(["timetable", "todo"]).optional(),
  use_priority_weights: z.boolean().optional(),
  ai_insights_enabled: z.boolean().optional(),
  weekly_report_day: z.number().int().min(1).max(6).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile update" },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const profilePatch: Record<string, unknown> = {};
  const settingsPatch: Record<string, unknown> = {};

  if (input.full_name !== undefined) profilePatch.full_name = input.full_name;
  if (input.timezone !== undefined) profilePatch.timezone = input.timezone;
  if (input.preferred_language !== undefined)
    profilePatch.preferred_language = input.preferred_language;
  if (input.preferred_reminder_channel !== undefined)
    profilePatch.preferred_reminder_channel = input.preferred_reminder_channel;
  if (input.whatsapp_country_code !== undefined)
    profilePatch.whatsapp_country_code = input.whatsapp_country_code;
  if (input.whatsapp_number !== undefined)
    profilePatch.whatsapp_number = input.whatsapp_number;
  if (input.dha_label !== undefined) profilePatch.dha_label = input.dha_label;
  if (input.avatar_url !== undefined) profilePatch.avatar_url = input.avatar_url;

  if (input.date_format !== undefined) settingsPatch.date_format = input.date_format;
  if (input.clock_format !== undefined) settingsPatch.clock_format = input.clock_format;
  if (input.theme !== undefined) settingsPatch.theme = input.theme;
  if (input.default_routine_mode !== undefined)
    settingsPatch.default_routine_mode = input.default_routine_mode;
  if (input.use_priority_weights !== undefined)
    settingsPatch.use_priority_weights = input.use_priority_weights;
  if (input.ai_insights_enabled !== undefined)
    settingsPatch.ai_insights_enabled = input.ai_insights_enabled;
  if (input.weekly_report_day !== undefined)
    settingsPatch.weekly_report_day = input.weekly_report_day;

  if (Object.keys(profilePatch).length > 0) {
    const { error } = await auth.supabase
      .from("user_profiles")
      .update(profilePatch)
      .eq("user_id", auth.user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (Object.keys(settingsPatch).length > 0) {
    const { error } = await auth.supabase
      .from("user_settings")
      .update(settingsPatch)
      .eq("user_id", auth.user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
