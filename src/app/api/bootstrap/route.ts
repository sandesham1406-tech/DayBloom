import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/auth";
import { ensureUserBootstrapped } from "@/lib/server/bootstrap";

export async function POST() {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const result = await ensureUserBootstrapped(auth.supabase, auth.user);
  return NextResponse.json({ ok: true, ...result });
}
