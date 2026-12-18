"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Flower2, Lock, Mail, Shield } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { Button, Card, Input } from "@/components/ui/primitives";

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
      await fetch("/api/bootstrap", { method: "POST" }).catch(() => null);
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
    <Card className="w-full max-w-md p-7">
      <div className="flex flex-col items-center text-center mb-6">
        <div className="w-12 h-12 rounded-2xl daybloom-pill-gradient flex items-center justify-center shadow-sm mb-3">
          <Flower2 className="w-6 h-6 text-[#344054]" />
        </div>
        <h1
          className="text-2xl font-bold text-[var(--text-main)]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Welcome back to DayBloom
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Your day. Your goals. Your growth.
        </p>
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[var(--muted)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
          <Shield className="w-3 h-3 text-[#5ba8d6]" />
          Private Personal Workspace
        </span>
      </div>

      {error ? (
        <div className="mb-4 rounded-2xl bg-[var(--status-missed)]/70 px-4 py-2.5 text-xs font-medium text-[var(--status-missed-ink)]">
          {error}
        </div>
      ) : null}

      <div className="space-y-4">
        <GoogleSignInButton onError={(msg) => setError(msg)} />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[var(--border-soft)]" />
          <span className="mx-3 text-[11px] text-[var(--text-secondary)]">
            or sign in with email
          </span>
          <div className="flex-grow border-t border-[var(--border-soft)]" />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 mt-3">
        <div>
          <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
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
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[var(--text-main)]">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs text-[#3b8db5] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3" />
            <Input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="pl-10"
            />
          </div>
        </div>

        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? "Signing in..." : "Sign In"}
        </Button>
      </form>

      <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
        First time here?{" "}
        <Link
          href="/signup"
          className="font-semibold text-[#3b8db5] hover:underline"
        >
          Set up your account
        </Link>
      </p>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 daybloom-gradient">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
