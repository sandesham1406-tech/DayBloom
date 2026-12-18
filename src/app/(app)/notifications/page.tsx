"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Heart,
  MessageCircle,
  Send,
  Trash2,
} from "lucide-react";
import { getMorningQuoteForDate } from "@/lib/domain/quotes";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { Button, Card, Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  const {
    profile,
    notificationPrefs,
    inAppNotifications,
    notificationLogs,
    whatsappEnv,
    todayDateKey,
    refreshAll,
    showToast,
  } = useDayBloom();

  const [countryCode, setCountryCode] = useState(
    profile?.whatsapp_country_code ?? "+91"
  );
  const [phoneNumber, setPhoneNumber] = useState(
    profile?.whatsapp_number ?? ""
  );
  const [consent, setConsent] = useState(Boolean(profile?.whatsapp_consent_at));
  const [whatsappEnabled, setWhatsappEnabled] = useState(
    Boolean(notificationPrefs?.whatsapp_enabled)
  );
  const [inAppEnabled, setInAppEnabled] = useState(
    notificationPrefs?.in_app_enabled ?? true
  );
  const [browserEnabled, setBrowserEnabled] = useState(
    Boolean(notificationPrefs?.browser_enabled)
  );
  const [offsets, setOffsets] = useState<number[]>(
    notificationPrefs?.default_offsets_min ?? [15, 5]
  );
  const [quietEnabled, setQuietEnabled] = useState(
    notificationPrefs?.quiet_hours_enabled ?? true
  );
  const [quietStart, setQuietStart] = useState(
    notificationPrefs?.quiet_hours_start?.slice(0, 5) ?? "22:30"
  );
  const [quietEnd, setQuietEnd] = useState(
    notificationPrefs?.quiet_hours_end?.slice(0, 5) ?? "05:15"
  );
  const [overdueNudge, setOverdueNudge] = useState(
    notificationPrefs?.overdue_nudge_enabled ?? true
  );
  const [dailySummary, setDailySummary] = useState(
    notificationPrefs?.daily_summary_enabled ?? true
  );
  const [morningQuoteEnabled, setMorningQuoteEnabled] = useState(
    notificationPrefs?.morning_quote_enabled ?? true
  );
  const [morningQuoteTime, setMorningQuoteTime] = useState(
    notificationPrefs?.morning_quote_time?.slice(0, 5) ?? "06:00"
  );
  const [saving, setSaving] = useState(false);
  const [testingWa, setTestingWa] = useState(false);

  function toggleOffset(min: number) {
    setOffsets((prev) =>
      prev.includes(min)
        ? prev.filter((x) => x !== min)
        : [...prev, min].sort((a, b) => b - a)
    );
  }

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_preferences",
        whatsapp_enabled: whatsappEnabled,
        in_app_enabled: inAppEnabled,
        browser_enabled: browserEnabled,
        default_offsets_min: offsets,
        quiet_hours_enabled: quietEnabled,
        quiet_hours_start: `${quietStart}:00`,
        quiet_hours_end: `${quietEnd}:00`,
        overdue_nudge_enabled: overdueNudge,
        daily_summary_enabled: dailySummary,
        morning_quote_enabled: morningQuoteEnabled,
        morning_quote_time: `${morningQuoteTime}:00`,
        whatsapp_country_code: countryCode,
        whatsapp_number: phoneNumber.trim() || null,
        whatsapp_consent: consent,
      }),
    });
    setSaving(false);
    if (res.ok) {
      await refreshAll();
      showToast("Notification & WhatsApp preferences saved.");
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error ?? "Failed to save preferences.", "error");
    }
  }

  async function enableBrowserNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      showToast("Browser notifications are not supported on this device.", "info");
      return;
    }
    const perm = await window.Notification.requestPermission();
    if (perm === "granted") {
      setBrowserEnabled(true);
      showToast("Browser notifications enabled as fallback!");
    } else {
      showToast("Browser notification permission was not granted.", "info");
    }
  }

  async function sendTestWhatsApp() {
    setTestingWa(true);
    const res = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send_test_whatsapp" }),
    });
    const json = await res.json().catch(() => ({}));
    setTestingWa(false);
    await refreshAll();
    if (res.ok) {
      showToast("WhatsApp test reminder sent and logged!");
    } else {
      showToast(json.error ?? "WhatsApp test failed.", "error");
    }
  }

  async function clearInApp() {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear_in_app" }),
    });
    await refreshAll();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Notifications & WhatsApp Automation
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Configure server-scheduled reminders that continue running even when
          your browser is closed (Sunday rest day always excluded).
        </p>
      </div>

      {/* Honest Server Integration Status */}
      {!whatsappEnv.configured ? (
        <Card className="border-[#F8D98A] bg-[var(--status-partial)]/25 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#9a6b0d] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-[var(--text-main)]">
              WhatsApp Setup Needed on Render (No Provider Keys Yet)
            </p>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              DayBloom&apos;s scheduler (<code className="font-mono">/api/cron/dispatch-reminders</code>)
              and delivery logger are ready, but Render doesn&apos;t have WhatsApp
              provider keys yet. <strong>Fastest free setup (Twilio Sandbox):</strong>{" "}
              set <code className="font-mono">WHATSAPP_PROVIDER=twilio</code>,{" "}
              <code className="font-mono">TWILIO_ACCOUNT_SID</code>,{" "}
              <code className="font-mono">TWILIO_AUTH_TOKEN</code>, and{" "}
              <code className="font-mono">TWILIO_WHATSAPP_FROM</code> in Render,
              then schedule a 5-min ping on <code className="font-mono">cron-job.org</code>.
            </p>
          </div>
        </Card>
      ) : (
        <Card className="border-[#95d6a4] bg-[var(--status-completed)]/25 flex items-center gap-3 text-xs">
          <CheckCircle2 className="w-5 h-5 text-[#2c7a47]" />
          <span>
            Official <strong>{whatsappEnv.provider.toUpperCase()}</strong>{" "}
            WhatsApp integration is configured on the server (template:{" "}
            <code className="font-mono">{whatsappEnv.reminderTemplate}</code>).
          </span>
        </Card>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={savePreferences}
          className="lg:col-span-7 space-y-4"
        >
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#4b9e68]" />
                <h2 className="font-semibold text-base text-[var(--text-main)]">
                  WhatsApp Connection & Consent
                </h2>
              </div>
              {profile?.whatsapp_verified ? (
                <span className="rounded-full bg-[var(--status-completed)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--status-completed-ink)]">
                  Verified
                </span>
              ) : (
                <span className="rounded-full bg-[var(--status-pending)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--status-pending-ink)]">
                  Unverified
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Country Code
                </label>
                <Input
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  placeholder="+91"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  WhatsApp Number
                </label>
                <Input
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="9876543210"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[var(--text-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 rounded accent-[#87CEEB]"
              />
              <span>
                I consent to receive automated routine reminders and check-in
                messages from DayBloom on this WhatsApp number (Monday–Saturday
                only).
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappEnabled}
                  onChange={(e) => setWhatsappEnabled(e.target.checked)}
                  className="rounded accent-[#87CEEB]"
                />
                Enable WhatsApp Reminders
              </label>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={sendTestWhatsApp}
                disabled={testingWa}
              >
                <Send className="w-3.5 h-3.5" />
                {testingWa ? "Sending..." : "Send Test Message"}
              </Button>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-semibold text-base text-[var(--text-main)]">
              Reminder Timing, Quiet Hours & Channels
            </h2>

            <div>
              <label className="block text-xs font-semibold mb-2">
                Default Reminder Intervals
              </label>
              <div className="flex flex-wrap gap-2">
                {[30, 15, 5, 0].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleOffset(m)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer",
                      offsets.includes(m)
                        ? "bg-[#87CEEB]/35 border-[#87CEEB] text-[var(--text-main)]"
                        : "border-[var(--border-soft)] text-[var(--text-secondary)]"
                    )}
                  >
                    {m === 0 ? "At start time" : `${m} mins before`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-2xl bg-[var(--muted)]/60 p-3.5">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={quietEnabled}
                  onChange={(e) => setQuietEnabled(e.target.checked)}
                  className="rounded accent-[#87CEEB]"
                />
                Respect Quiet Hours (no reminders sent during sleep)
              </label>
              {quietEnabled ? (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Quiet Start
                    </label>
                    <Input
                      type="time"
                      value={quietStart}
                      onChange={(e) => setQuietStart(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Quiet End
                    </label>
                    <Input
                      type="time"
                      value={quietEnd}
                      onChange={(e) => setQuietEnd(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inAppEnabled}
                  onChange={(e) => setInAppEnabled(e.target.checked)}
                />
                In-App Notification Center
              </label>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={browserEnabled}
                    onChange={(e) => setBrowserEnabled(e.target.checked)}
                  />
                  Browser Notification Fallback
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={enableBrowserNotifications}
                >
                  Grant Browser Permission
                </Button>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overdueNudge}
                  onChange={(e) => setOverdueNudge(e.target.checked)}
                />
                Gentle check-in when a scheduled activity passes unresolved
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dailySummary}
                  onChange={(e) => setDailySummary(e.target.checked)}
                />
                Daily progress summary notification
              </label>

              <div className="rounded-2xl bg-[#FCE4EF]/55 dark:bg-pink-950/25 border border-[#F6B6D2] p-3.5 space-y-2 mt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 font-semibold cursor-pointer text-[#5e2340] dark:text-pink-200">
                    <input
                      type="checkbox"
                      checked={morningQuoteEnabled}
                      onChange={(e) => setMorningQuoteEnabled(e.target.checked)}
                      className="accent-[#F6B6D2]"
                    />
                    <Heart className="w-3.5 h-3.5 text-[#d86c97]" />
                    Daily Morning Sweet Quote (Mon–Sat only)
                  </label>
                  <Input
                    type="time"
                    value={morningQuoteTime}
                    onChange={(e) => setMorningQuoteTime(e.target.value)}
                    className="w-28 h-8 text-xs"
                  />
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] italic">
                  Sample today:{" "}
                  {getMorningQuoteForDate(todayDateKey) ??
                    "Sunday Rest Day — no morning quote sent."}
                </p>
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Notification Settings"}
            </Button>
          </Card>
        </form>

        {/* Right Column: In-App Center + Delivery Logs */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold text-sm">
                <Bell className="w-4 h-4 text-[#5ba8d6]" />
                In-App Notifications ({inAppNotifications.length})
              </span>
              {inAppNotifications.length > 0 ? (
                <Button size="sm" variant="ghost" onClick={clearInApp}>
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </Button>
              ) : null}
            </div>
            {inAppNotifications.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-4 text-center">
                No notifications yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {inAppNotifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl bg-[var(--muted)]/60 p-2.5 text-xs"
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="text-[var(--text-secondary)]">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="font-semibold text-sm">
              Message Delivery Logs ({notificationLogs.length})
            </h2>
            {notificationLogs.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-4 text-center">
                Delivery statuses (sent, delivered, read, failed, skipped) will
                appear here.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {notificationLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[var(--border-soft)] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase text-[10px]">
                        {log.channel} · {log.recipient ?? "in-app"}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          log.status === "delivered" ||
                            log.status === "sent" ||
                            log.status === "read"
                            ? "bg-[var(--status-completed)] text-[var(--status-completed-ink)]"
                            : log.status === "failed"
                            ? "bg-[var(--status-missed)] text-[var(--status-missed-ink)]"
                            : "bg-[var(--status-partial)] text-[var(--status-partial-ink)]"
                        )}
                      >
                        {log.status}
                      </span>
                    </div>
                    {log.error_message ? (
                      <p className="text-[11px] text-[var(--status-missed-ink)]">
                        {log.error_message}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
