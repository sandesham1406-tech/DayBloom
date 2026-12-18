"use client";

import React, { useState } from "react";
import { Download, KeyRound, Plus, Trash2, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useDayBloom } from "@/components/providers/DayBloomProvider";
import {
  AVAILABLE_ICON_NAMES,
  CategoryIcon,
} from "@/components/ui/CategoryIcon";
import { Button, Card, Input, Modal, Select } from "@/components/ui/primitives";
import type { Category } from "@/types/daybloom";

const TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Asia/Dubai",
  "Asia/Singapore",
  "Australia/Sydney",
];

export default function SettingsPage() {
  const { profile, settings, categories, todayDateKey, refreshAll, showToast } =
    useDayBloom();

  const [fullName, setFullName] = useState(profile?.full_name ?? "Bhondhuu");
  const [timezone, setTimezone] = useState(profile?.timezone ?? "Asia/Kolkata");
  const [dateFormat, setDateFormat] = useState(
    settings?.date_format ?? "DD MMM YYYY"
  );
  const [clockFormat, setClockFormat] = useState(
    settings?.clock_format ?? "12h"
  );
  const [theme, setTheme] = useState(settings?.theme ?? "light");
  const [defaultMode, setDefaultMode] = useState(
    settings?.default_routine_mode ?? "timetable"
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Category creation & deletion state
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState("#F6B6D2");
  const [newCatIcon, setNewCatIcon] = useState("Sparkles");
  const [deleteCatTarget, setDeleteCatTarget] = useState<Category | null>(null);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: fullName.trim(),
        timezone,
        date_format: dateFormat,
        clock_format: clockFormat,
        theme,
        default_routine_mode: defaultMode,
      }),
    });
    setSavingProfile(false);
    if (res.ok) {
      await refreshAll();
      showToast("Profile & preferences updated!");
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error ?? "Failed to update settings.", "error");
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newCatName.trim(),
        color: newCatColor,
        icon: newCatIcon,
      }),
    });
    if (res.ok) {
      setNewCatName("");
      await refreshAll();
      showToast("Category created.");
    }
  }

  async function handleRenameCategory(id: string, name: string, color: string) {
    await fetch("/api/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, name, color }),
    });
    await refreshAll();
    showToast("Category updated.");
  }

  async function handleDeleteCategory(cat: Category) {
    const res = await fetch(`/api/categories?id=${encodeURIComponent(cat.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setDeleteCatTarget(null);
      await refreshAll();
      showToast(`Deleted category "${cat.name}".`, "info");
    } else {
      showToast("Failed to delete category.", "error");
    }
  }

  async function sendPasswordReset() {
    if (!profile?.email) return;
    const supabase = createClient();
    await supabase.auth.resetPasswordForEmail(profile.email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    showToast(`Password reset email sent to ${profile.email}.`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Profile & Personalization
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Configure your profile, clock, theme, custom categories, and exports.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 space-y-4"
        >
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[#5ba8d6]" />
              <h2 className="font-semibold text-base">Personal Profile</h2>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Full Name
              </label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <Input value={profile?.email ?? ""} disabled />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Time Zone
              </label>
              <Select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Clock Format
                </label>
                <Select
                  value={clockFormat}
                  onChange={(e) =>
                    setClockFormat(e.target.value as "12h" | "24h")
                  }
                >
                  <option value="12h">12-hour (AM/PM)</option>
                  <option value="24h">24-hour</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Date Format
                </label>
                <Select
                  value={dateFormat}
                  onChange={(e) =>
                    setDateFormat(
                      e.target.value as
                        | "DD MMM YYYY"
                        | "YYYY-MM-DD"
                        | "MM/DD/YYYY"
                    )
                  }
                >
                  <option value="DD MMM YYYY">DD MMM YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                </Select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Theme
                </label>
                <Select
                  value={theme}
                  onChange={(e) =>
                    setTheme(e.target.value as "light" | "dark" | "system")
                  }
                >
                  <option value="light">Pastel Light</option>
                  <option value="dark">Calm Dark</option>
                  <option value="system">System Preference</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Default Routine Mode
                </label>
                <Select
                  value={defaultMode}
                  onChange={(e) =>
                    setDefaultMode(e.target.value as "timetable" | "todo")
                  }
                >
                  <option value="timetable">Time-Based Timetable</option>
                  <option value="todo">Simple To-Do List</option>
                </Select>
              </div>
            </div>

            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? "Saving..." : "Save Settings"}
            </Button>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-semibold text-base">Account & PDF Report</h2>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={sendPasswordReset}
              >
                <KeyRound className="w-4 h-4" />
                Send Password Reset Email
              </Button>
              <a
                href={`/api/reports/export?format=pdf&scope=daily&date=${todayDateKey}`}
              >
                <Button type="button" size="sm" variant="softPink">
                  <Download className="w-4 h-4" />
                  Export Today PDF
                </Button>
              </a>
            </div>
          </Card>
        </form>

        {/* Category Manager */}
        <Card className="lg:col-span-6 space-y-4">
          <div>
            <h2 className="font-semibold text-base">
              Activity Categories ({categories.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Create, rename, or recolor categories to match your semester and
              personal life.
            </p>
          </div>

          <form
            onSubmit={handleCreateCategory}
            className="flex flex-wrap items-center gap-2"
          >
            <Input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              className="flex-1 min-w-36"
            />
            <Input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="w-12 p-1 cursor-pointer"
              title="Pick pastel color"
            />
            <Select
              value={newCatIcon}
              onChange={(e) => setNewCatIcon(e.target.value)}
              className="w-32"
            >
              {AVAILABLE_ICON_NAMES.map((icon) => (
                <option key={icon} value={icon}>
                  {icon}
                </option>
              ))}
            </Select>
            <Button type="submit" size="sm">
              <Plus className="w-4 h-4" />
              Add
            </Button>
          </form>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="rounded-xl border border-[var(--border-soft)] p-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: cat.color }}
                  >
                    <CategoryIcon
                      name={cat.icon}
                      className="w-4 h-4 text-[#344054]"
                    />
                  </span>
                  <span className="text-xs font-semibold truncate">
                    {cat.name}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="color"
                    defaultValue={cat.color}
                    onChange={(e) =>
                      handleRenameCategory(cat.id, cat.name, e.target.value)
                    }
                    className="w-7 h-7 rounded cursor-pointer border-none bg-transparent"
                    title="Change color"
                  />
                  {!cat.is_default ? (
                    <button
                      type="button"
                      onClick={() => setDeleteCatTarget(cat)}
                      className="p-1.5 rounded-lg hover:bg-[var(--muted)] text-[#c84e69] cursor-pointer"
                      title="Delete custom category"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Modal
        open={Boolean(deleteCatTarget)}
        onClose={() => setDeleteCatTarget(null)}
        title={`Delete category "${deleteCatTarget?.name ?? ""}"?`}
        subtitle="Existing historical snapshots remain untouched."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setDeleteCatTarget(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() =>
              deleteCatTarget && void handleDeleteCategory(deleteCatTarget)
            }
          >
            <Trash2 className="w-4 h-4" />
            Confirm Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
