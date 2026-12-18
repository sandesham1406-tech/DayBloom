"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Flower2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { FloatingPastelBackdrop } from "@/components/auth/AuthIllustration";
import { FooterSignature } from "@/components/layout/FooterSignature";
import { Button, Card, Input } from "@/components/ui/primitives";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        }
      );
      if (resetErr) {
        setError(resetErr.message);
        setLoading(false);
        return;
      }
      setSent(true);
      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col justify-between p-4 daybloom-gradient overflow-hidden">
      <FloatingPastelBackdrop />
      <div className="flex-1 flex items-center justify-center relative z-10">
        <Card className="w-full max-w-md p-7">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-11 h-11 rounded-2xl daybloom-pill-gradient flex items-center justify-center mb-3">
              <Flower2 className="w-5 h-5 text-[#344054]" />
            </div>
            <h1 className="text-xl font-bold text-[var(--text-main)]">
              Reset your password
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              We&apos;ll send a secure reset link to your email.
            </p>
          </div>

          {error ? (
            <div className="mb-4 rounded-2xl bg-[var(--status-missed)]/70 px-4 py-2.5 text-xs text-[var(--status-missed-ink)]">
              {error}
            </div>
          ) : null}

          {sent ? (
            <div className="rounded-2xl bg-[var(--status-completed)]/70 p-4 text-xs text-[var(--status-completed-ink)]">
              Password reset link sent to <strong>{email}</strong>. Check your
              inbox to continue.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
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
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Sending link..." : "Send Reset Link"}
              </Button>
            </form>
          )}

          <p className="mt-5 text-center text-xs">
            <Link href="/login" className="text-[#c74f82] hover:underline font-medium">
              Back to login
            </Link>
          </p>
        </Card>
      </div>
      <div className="relative z-10">
        <FooterSignature />
      </div>
    </div>
  );
}
