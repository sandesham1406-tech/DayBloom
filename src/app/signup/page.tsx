"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Flower2, Globe, Lock, Mail, Shield, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  AuthPlannerIllustration,
  FloatingPastelBackdrop,
  MobileAuthBannerIllustration,
} from "@/components/auth/AuthIllustration";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { FooterSignature } from "@/components/layout/FooterSignature";
import {
  Button,
  Card,
  Input,
  PasswordInput,
  Select,
} from "@/components/ui/primitives";

const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Asia/Dubai",
  "Asia/Singapore",
  "Australia/Sydney",
];

export default function SignUpPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("Bhondhuu");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const checkRes = await fetch("/api/auth/check-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!checkRes.ok) {
        const checkJson = await checkRes.json().catch(() => ({}));
        setError(
          checkJson.error ?? "This DayBloom workspace is private."
        );
        setLoading(false);
        return;
      }

      const supabase = createClient();
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim() || "Bhondhuu",
            timezone,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (signUpErr) {
        setError(signUpErr.message);
        setLoading(false);
        return;
      }

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
        return;
      }

      setNotice(
        "Account created! Check your email for the confirmation link, then sign in."
      );
      setLoading(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create account."
      );
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-dvh flex flex-col justify-between px-3 py-2 sm:p-6 daybloom-gradient overflow-hidden">
      <FloatingPastelBackdrop />
      <div className="flex-1 flex items-center justify-center relative z-10">
        <div className="w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center">
          <div className="hidden lg:flex lg:col-span-6 flex-col items-center text-center space-y-5 px-4">
            <AuthPlannerIllustration />
            <div className="space-y-2 max-w-sm">
              <h2
                className="text-2xl font-bold text-[var(--text-main)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Plan gently, stay consistent 🩷
              </h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Preloaded with your Monday–Saturday routine, Husband 🩷 quality
                time blocks, and peaceful Sunday rest days.
              </p>
            </div>
          </div>

          <Card className="lg:col-span-6 w-full max-w-md mx-auto p-4 sm:p-7 border-[#F6B6D2]/70 bg-white/95 dark:bg-[var(--card)]/95 backdrop-blur-md">
            <div className="mb-3 lg:hidden">
              <MobileAuthBannerIllustration />
            </div>

            <div className="flex flex-col items-center text-center mb-3.5 sm:mb-5">
              <div className="w-12 h-12 rounded-2xl daybloom-pill-gradient flex items-center justify-center shadow-sm mb-3">
                <Flower2 className="w-6 h-6 text-[#344054]" />
              </div>
              <h1
                className="text-2xl font-bold text-[var(--text-main)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Start your DayBloom routine
              </h1>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#FCE4EF] px-2.5 py-0.5 text-[10px] font-semibold text-[#6d1f42]">
                <Shield className="w-3 h-3 text-[#d86c97]" />
                Private Workspace (Authorized Emails Only)
              </span>
            </div>

            {error ? (
              <div className="mb-4 rounded-2xl bg-[var(--status-missed)]/75 px-4 py-2.5 text-xs font-medium text-[var(--status-missed-ink)]">
                {error}
              </div>
            ) : null}

            {notice ? (
              <div className="mb-4 rounded-2xl bg-[var(--status-completed)]/75 px-4 py-3 text-xs font-medium text-[var(--status-completed-ink)]">
                {notice}
              </div>
            ) : null}

            <div className="space-y-3.5">
              <GoogleSignInButton
                label="Continue with Google"
                onError={(msg) => setError(msg)}
              />

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-[var(--border-soft)]" />
                <span className="mx-3 text-[11px] text-[var(--text-secondary)]">
                  or create with email
                </span>
                <div className="flex-grow border-t border-[var(--border-soft)]" />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 mt-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                  Your name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3" />
                  <Input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Bhondhuu"
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3" />
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                  Password (min 8 characters)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3 z-10 pointer-events-none" />
                  <PasswordInput
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                  <Globe className="w-3.5 h-3.5 inline mr-1" />
                  Time zone
                </label>
                <Select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                {loading ? "Creating workspace..." : "Create Account"}
              </Button>
            </form>

            <p className="mt-5 text-center text-xs text-[var(--text-secondary)]">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-[#c74f82] hover:underline"
              >
                Sign in
              </Link>
            </p>
          </Card>
        </div>
      </div>
      <div className="relative z-10">
        <FooterSignature />
      </div>
    </div>
  );
}
