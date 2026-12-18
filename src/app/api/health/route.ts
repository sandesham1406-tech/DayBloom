import { NextResponse } from "next/server";
import { getSupabaseEnv, getWhatsAppEnv } from "@/lib/supabase/config";

export async function GET() {
  const supabase = getSupabaseEnv();
  const whatsapp = getWhatsAppEnv();

  return NextResponse.json({
    ok: true,
    service: "daybloom",
    supabaseConfigured: supabase.isConfigured,
    whatsappConfigured: whatsapp.isConfigured,
    whatsappProvider: whatsapp.provider,
    timestamp: new Date().toISOString(),
  });
}
