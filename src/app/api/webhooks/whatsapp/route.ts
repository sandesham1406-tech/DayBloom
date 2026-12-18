import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getWhatsAppEnv } from "@/lib/supabase/config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const env = getWhatsAppEnv();

  if (mode === "subscribe" && token === env.webhookVerifyToken && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Webhook verification failed" }, { status: 403 });
}

export async function POST(request: Request) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ received: true, persisted: false });
  }

  const payload = await request.json().catch(() => null);
  const entries = (payload?.entry as Array<Record<string, unknown>>) ?? [];

  for (const entry of entries) {
    const changes = (entry.changes as Array<Record<string, unknown>>) ?? [];
    for (const change of changes) {
      const value = (change.value as Record<string, unknown>) ?? {};
      const statuses = (value.statuses as Array<Record<string, unknown>>) ?? [];
      for (const st of statuses) {
        const msgId = String(st.id ?? "");
        const statusStr = String(st.status ?? "");
        if (!msgId) continue;
        if (
          statusStr === "sent" ||
          statusStr === "delivered" ||
          statusStr === "read" ||
          statusStr === "failed"
        ) {
          await admin
            .from("notification_logs")
            .update({
              status: statusStr,
              delivered_at:
                statusStr === "delivered" || statusStr === "read"
                  ? new Date().toISOString()
                  : null,
              error_message:
                statusStr === "failed"
                  ? JSON.stringify(st.errors ?? "Delivery failed")
                  : null,
            })
            .eq("provider_message_id", msgId);
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}
