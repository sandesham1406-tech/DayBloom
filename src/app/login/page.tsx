"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Flower2, Lock, Mail, Shield } from "lucide-react";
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
} from "@/components/ui/primitives";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    urlError === "private_access_denied"
      ? "Access denied: this DayBloom workspace is private and limited to authorized members."
      : urlError === "auth_callback_failed"
      ? "Authentication link could not be verified. Please try signing in again."
      : null
  );
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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
          checkJson.error ?? "This private workspace is restricted."
        );
        setLoading(false);
        return;
      }

      const supabase = createClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError(authErr.message);
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in right now."
      );
      setLoading(false);
    }
  }

  return (
    <div className="relative z-10 w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center">
      <div className="hidden lg:flex lg:col-span-6 flex-col items-center text-center space-y-5 px-4">
        <AuthPlannerIllustration />
        <div className="space-y-2 max-w-sm">
          <h2
            className="text-2xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Every morning is a fresh bloom 🌸
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Your calm personal routine assistant — built for Monday–Saturday
            focus, mindful reflections, and guilt-free Sundays.
          </p>
        </div>
      </div>

      <Card className="lg:col-span-6 w-full max-w-md mx-auto p-4 sm:p-7 border-[#F6B6D2]/70 bg-white/95 dark:bg-[var(--card)]/95 backdrop-blur-md">
        <div className="mb-3 lg:hidden">
          <MobileAuthBannerIllustration />
        </div>

        <div className="flex flex-col items-center text-center mb-3.5 sm:mb-5">
          <div className="hidden sm:flex w-11 h-11 rounded-2xl daybloom-pill-gradient items-center justify-center shadow-sm mb-2.5">
            <Flower2 className="w-5 h-5 text-[#344054]" />
          </div>
          <h1
            className="text-xl sm:text-2xl font-bold text-[var(--text-main)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Welcome back to DayBloom
          </h1>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[11px] text-[var(--text-secondary)]">
              Your day. Your goals. Your growth.
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE4EF] px-2 py-0.5 text-[10px] font-semibold text-[#6d1f42]">
              <Shield className="w-2.5 h-2.5 text-[#d86c97]" />
              Private
            </span>
          </div>
        </div>

        {error ? (
          <div className="mb-3 rounded-2xl bg-[var(--status-missed)]/75 px-3.5 py-2 text-xs font-medium text-[var(--status-missed-ink)]">
            {error}
          </div>
        ) : null}

        <div className="space-y-2.5 sm:space-y-3.5">
          <GoogleSignInButton onError={(msg) => setError(msg)} />

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-[var(--border-soft)]" />
            <span className="mx-3 text-[11px] text-[var(--text-secondary)]">
              or sign in with email
            </span>
            <div className="flex-grow border-t border-[var(--border-soft)]" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 sm:space-y-3.5 mt-2.5 sm:mt-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-2.5 sm:top-3" />
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pl-10 h-9 sm:h-10"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-[var(--text-main)]">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs text-[#c74f82] hover:underline font-medium"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-2.5 sm:top-3 z-10 pointer-events-none" />
              <PasswordInput
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pl-10 h-9 sm:h-10"
              />
            </div>
          </div>

          <Button type="submit" className="w-full h-10 sm:h-11" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </form>

        <p className="mt-3.5 sm:mt-5 text-center text-xs text-[var(--text-secondary)]">
          First time here?{" "}
          <Link
            href="/signup"
            className="font-semibold text-[#c74f82] hover:underline"
          >
            Set up your account
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="relative min-h-dvh flex flex-col justify-between px-3 py-2 sm:p-6 daybloom-gradient overflow-hidden">
      <FloatingPastelBackdrop />
      <div className="flex-1 flex items-center justify-center py-1">
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </div>
      <div className="relative z-10 [&>footer]:py-2">
        <FooterSignature />
      </div>
    </div>
  );
}
