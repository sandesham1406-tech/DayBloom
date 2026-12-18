import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import { autoLockExpiredSchedules } from "@/lib/server/schedules";

export async function POST() {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const { data: profile } = await auth.supabase
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  const tz = profile?.timezone ?? "Asia/Kolkata";
  const lockedCount = await autoLockExpiredSchedules(
    auth.supabase,
    auth.user.id,
    tz
  );

  return NextResponse.json({ ok: true, lockedCount });
}
