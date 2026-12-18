import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import { MISSED_REASON_CATEGORIES } from "@/types/daybloom";

const patchReasonSchema = z.object({
  id: z.string().uuid(),
  reason_category: z.enum(MISSED_REASON_CATEGORIES as [string, ...string[]]),
  written_explanation: z.string().trim().min(3).max(1000),
});

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = patchReasonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid reason update" },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchErr } = await auth.supabase
    .from("missed_activity_reasons")
    .select("*")
    .eq("id", parsed.data.id)
    .eq("user_id", auth.user.id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Missed reason record not found" }, { status: 404 });
  }

  const { data: updated, error } = await auth.supabase
    .from("missed_activity_reasons")
    .update({
      reason_category: parsed.data.reason_category,
      written_explanation: parsed.data.written_explanation,
    })
    .eq("id", existing.id)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("activity_history").insert({
    user_id: auth.user.id,
    schedule_id: existing.schedule_id,
    activity_id: existing.activity_id,
    scheduled_date: existing.scheduled_date,
    action: "missed_reason_corrected",
    previous_status: "missed",
    new_status: "missed",
    previous_payload: {
      reason_category: existing.reason_category,
      written_explanation: existing.written_explanation,
    },
    new_payload: {
      reason_category: parsed.data.reason_category,
      written_explanation: parsed.data.written_explanation,
    },
    note: "Corrected missed activity reason with audit trail.",
  });

  return NextResponse.json({ reason: updated });
}
