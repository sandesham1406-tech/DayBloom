"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCheck,
  Clock,
  Flower2,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  RotateCcw,
  Settings,
  Sun,
  TrendingUp,
  X,
  AlertTriangle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/routine", label: "My Routine", icon: ListChecks },
  { href: "/timetable", label: "Timetable", icon: Clock },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/progress", label: "Daily Progress", icon: Activity },
  { href: "/analytics/weekly", label: "Weekly Analytics", icon: LineChart },
  { href: "/analytics/monthly", label: "Monthly Analytics", icon: BarChart3 },
  { href: "/missed", label: "Missed & Reasons", icon: AlertTriangle },
  { href: "/insights", label: "Insights", icon: Lightbulb },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Profile & Settings", icon: Settings },
];

const MOBILE_PRIMARY = [
  { href: "/dashboard", label: "Today", icon: LayoutDashboard },
  { href: "/routine", label: "Routine", icon: ListChecks },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/analytics/weekly", label: "Analytics", icon: TrendingUp },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    profile,
    settings,
    inAppNotifications,
    refreshAll,
    toast,
    undoState,
    undoLastChange,
    dismissUndo,
  } = useDayBloom();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);

  const unreadCount = inAppNotifications.filter((n) => !n.is_read).length;

  async function toggleTheme() {
    const nextTheme = settings?.theme === "dark" ? "light" : "dark";
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: nextTheme }),
    });
    await refreshAll();
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_read" }),
    });
    await refreshAll();
  }

  return (
    <div className="min-h-screen flex bg-[var(--background)] text-[var(--foreground)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-soft)] bg-[var(--card)]/90 backdrop-blur-md z-30">
        <div className="p-5 flex items-center gap-3 border-b border-[var(--border-soft)]">
          <div className="w-10 h-10 rounded-2xl daybloom-gradient flex items-center justify-center shadow-sm">
            <Flower2 className="w-5 h-5 text-[#344054]" />
          </div>
          <div>
            <p className="font-bold text-base tracking-tight text-[var(--text-main)]">
              DayBloom
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Your day. Your growth.
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-[#87CEEB]/30 to-[#FCE4EF]/70 text-[var(--text-main)] font-semibold shadow-2xs"
                    : "text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--text-main)]"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.href === "/notifications" && unreadCount > 0 ? (
                  <span className="rounded-full bg-[#F6B6D2] px-2 py-0.5 text-[10px] font-bold text-[#5e2340]">
                    {unreadCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-soft)] space-y-2">
          <div className="flex items-center justify-between px-2 py-1">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-main)] truncate">
                {profile?.full_name ?? "Bhondhuu"}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {profile?.timezone ?? "Asia/Kolkata"}
              </p>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-2 rounded-xl hover:bg-[var(--muted)] text-[var(--text-secondary)] cursor-pointer"
            >
              {settings?.theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="w-full justify-start text-xs"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Mobile/Tablet + Quick Actions) */}
        <header className="sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 h-14 bg-[var(--background)]/85 backdrop-blur-md border-b border-[var(--border-soft)] lg:border-none">
          <div className="flex items-center gap-2.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="p-2 rounded-xl hover:bg-[var(--card)] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link href="/dashboard" className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl daybloom-gradient flex items-center justify-center">
                <Flower2 className="w-4 h-4 text-[#344054]" />
              </div>
              <span className="font-bold text-sm">DayBloom</span>
            </Link>
          </div>

          <div className="hidden lg:block" />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="lg:hidden p-2 rounded-xl hover:bg-[var(--card)] text-[var(--text-secondary)] cursor-pointer"
            >
              {settings?.theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setNotifDrawerOpen((o) => !o)}
              aria-label="Open notifications"
              className="relative p-2 rounded-xl bg-[var(--card)] border border-[var(--border-soft)] hover:bg-[var(--muted)] cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[var(--text-main)]" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#F6B6D2] text-[#5e2340] text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 pb-24 lg:pb-10 pt-2 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--card)]/95 backdrop-blur-md border-t border-[var(--border-soft)] px-2 py-1.5 flex items-center justify-around">
        {MOBILE_PRIMARY.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-medium",
                active
                  ? "text-[#1e3148] dark:text-[#87CEEB] font-semibold"
                  : "text-[var(--text-secondary)]"
              )}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer"
        >
          <Menu className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile / Tablet Slide-over Navigation */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[var(--card)] h-full p-5 flex flex-col z-10 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl daybloom-gradient flex items-center justify-center">
                  <Flower2 className="w-4 h-4 text-[#344054]" />
                </div>
                <span className="font-bold text-base">DayBloom</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-xl hover:bg-[var(--muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium",
                      active
                        ? "bg-[#87CEEB]/25 text-[var(--text-main)] font-semibold"
                        : "text-[var(--text-secondary)]"
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
            <Button
              variant="ghost"
              onClick={handleLogout}
              className="mt-4 justify-start"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </Button>
          </div>
        </div>
      ) : null}

      {/* Notification Center Popover */}
      {notifDrawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/20"
            onClick={() => setNotifDrawerOpen(false)}
          />
          <div className="relative w-full max-w-sm bg-[var(--card)] h-full shadow-2xl border-l border-[var(--border-soft)] p-5 flex flex-col z-10">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-soft)]">
              <h3 className="font-semibold text-base">Notification Center</h3>
              <div className="flex items-center gap-2">
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="text-xs text-[#4b9ec4] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark read
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setNotifDrawerOpen(false)}
                  className="p-1 rounded-lg hover:bg-[var(--muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
              {inAppNotifications.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-8 text-center">
                  All caught up! Activity reminders and daily summaries appear here.
                </p>
              ) : (
                inAppNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={cn(
                      "rounded-2xl p-3 border text-xs transition-colors",
                      n.is_read
                        ? "border-[var(--border-soft)] bg-[var(--muted)]/40"
                        : "border-[#87CEEB] bg-[#EFF9FF] dark:bg-sky-950/30"
                    )}
                  >
                    <p className="font-semibold text-[var(--text-main)]">{n.title}</p>
                    <p className="text-[var(--text-secondary)] mt-0.5">{n.body}</p>
                  </div>
                ))
              )}
            </div>

            <Link
              href="/notifications"
              onClick={() => setNotifDrawerOpen(false)}
              className="mt-2 text-center text-xs font-semibold text-[#4b9ec4] hover:underline py-2"
            >
              Manage WhatsApp & Notification Settings →
            </Link>
          </div>
        </div>
      ) : null}

      {/* Floating Undo Banner & Toast */}
      <div className="fixed bottom-20 lg:bottom-6 right-4 z-40 flex flex-col items-end gap-2 max-w-sm">
        {undoState ? (
          <div className="flex items-center gap-3 rounded-2xl bg-[var(--card)] border border-[#87CEEB] shadow-lg px-4 py-2.5 text-xs">
            <span className="text-[var(--text-main)]">
              Updated <strong>{undoState.title}</strong>
            </span>
            <button
              type="button"
              onClick={undoLastChange}
              className="inline-flex items-center gap-1 font-semibold text-[#3182a8] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={dismissUndo}
              aria-label="Dismiss undo"
              className="text-[var(--text-secondary)] hover:text-[var(--text-main)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {toast ? (
          <div
            className={cn(
              "rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-lg border",
              toast.type === "error"
                ? "bg-[var(--status-missed)] text-[var(--status-missed-ink)] border-[#e88ea2]"
                : toast.type === "info"
                ? "bg-[var(--status-pending)] text-[var(--status-pending-ink)] border-[#87CEEB]"
                : "bg-[var(--status-completed)] text-[var(--status-completed-ink)] border-[#97d4a5]"
            )}
          >
            {toast.message}
          </div>
        ) : null}
      </div>
    </div>
  );
}
