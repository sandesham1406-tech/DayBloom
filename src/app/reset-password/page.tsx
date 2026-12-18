"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Flower2, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { FloatingPastelBackdrop } from "@/components/auth/AuthIllustration";
import { FooterSignature } from "@/components/layout/FooterSignature";
import { Button, Card, PasswordInput } from "@/components/ui/primitives";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message);
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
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
              Choose a new password
            </h1>
          </div>

          {error ? (
            <div className="mb-4 rounded-2xl bg-[var(--status-missed)]/70 px-4 py-2.5 text-xs text-[var(--status-missed-ink)]">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3 z-10 pointer-events-none" />
              <PasswordInput
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="pl-10"
              />
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3 z-10 pointer-events-none" />
              <PasswordInput
                minLength={8}
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Confirm new password"
                className="pl-10"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Updating..." : "Update Password"}
            </Button>
          </form>
        </Card>
      </div>
      <div className="relative z-10">
        <FooterSignature />
      </div>
    </div>
  );
}
