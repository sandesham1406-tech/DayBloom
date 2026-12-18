import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BarChart3,
  BellRing,
  CalendarHeart,
  CheckCircle2,
  Flower2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { FooterSignature } from "@/components/layout/FooterSignature";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const { isConfigured } = getSupabaseEnv();

  if (isConfigured) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = (await supabase?.auth.getUser()) ?? { data: { user: null } };

    if (user) {
      redirect("/dashboard");
    }
  }

  return (
    <div className="min-h-screen bg-[var(--background)] flex flex-col">
      <header className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl daybloom-gradient flex items-center justify-center shadow-sm">
            <Flower2 className="w-5 h-5 text-[#344054]" />
          </div>
          <div>
            <span className="font-bold text-lg text-[var(--text-main)]">
              DayBloom
            </span>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Your day. Your goals. Your growth.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="px-4 py-2 rounded-xl text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--card)] transition"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#87CEEB] hover:bg-[#6ec2e6] text-[#1e3148] shadow-sm transition"
          >
            Get Started
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 sm:py-16 flex flex-col justify-center">
        {!isConfigured ? (
          <div className="mb-8 rounded-3xl border border-[#F6B6D2] bg-[#FCE4EF]/70 p-5 text-sm text-[#5e2340]">
            <p className="font-semibold mb-1">
              Environment Setup Needed Before Sign-In
            </p>
            <p className="text-xs leading-relaxed">
              Supabase credentials are not configured yet in{" "}
              <code className="font-mono bg-white/70 px-1.5 py-0.5 rounded">
                .env.local
              </code>
              . Add{" "}
              <code className="font-mono bg-white/70 px-1.5 py-0.5 rounded">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{" "}
              and{" "}
              <code className="font-mono bg-white/70 px-1.5 py-0.5 rounded">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{" "}
              and run{" "}
              <code className="font-mono bg-white/70 px-1.5 py-0.5 rounded">
                supabase/migrations/0001_initial_schema.sql
              </code>{" "}
              to activate authentication and database persistence.
            </p>
          </div>
        ) : null}

        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#FCE4EF] px-3.5 py-1 text-xs font-semibold text-[#5e2340]">
              <Sparkles className="w-3.5 h-3.5" />
              Personal Routine, Accountability & Analytics
            </span>

            <h1
              className="text-4xl sm:text-5xl font-bold leading-tight text-[var(--text-main)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              A calm, thoughtful assistant for every day of your week.
            </h1>

            <p className="text-base text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Organize your Monday–Saturday timetable or flexible to-dos, log
              honest reflections when plans shift, inspect connected daily
              productivity trends, receive WhatsApp reminders, and keep every
              Sunday 100% yours to rest.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/signup"
                className="px-6 py-3 rounded-2xl text-sm font-semibold bg-[#87CEEB] hover:bg-[#6ec2e6] text-[#1e3148] shadow-sm transition"
              >
                Create Your Account
              </Link>
              <Link
                href="/login"
                className="px-6 py-3 rounded-2xl text-sm font-semibold bg-[var(--card)] border border-[var(--border-soft)] text-[var(--text-main)] hover:bg-[var(--muted)] transition"
              >
                Sign In to Continue
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid sm:grid-cols-2 gap-4">
            <div className="daybloom-card p-5 space-y-2">
              <CheckCircle2 className="w-6 h-6 text-[#4b9e68]" />
              <h3 className="font-semibold text-sm">Mindful Accountability</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Completed, partial percentage, or missed with a thoughtful
                reason — never guilt, always clarity.
              </p>
            </div>
            <div className="daybloom-card p-5 space-y-2">
              <BarChart3 className="w-6 h-6 text-[#5caed4]" />
              <h3 className="font-semibold text-sm">Interactive Trends</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Tap any day on your Mon–Sat connected line graph to see exact
                completed & missed sessions.
              </p>
            </div>
            <div className="daybloom-card p-5 space-y-2">
              <CalendarHeart className="w-6 h-6 text-[#a278d8]" />
              <h3 className="font-semibold text-sm">Sunday Rest Day</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Zero tasks, zero reminders, and zero score penalties on Sundays.
              </p>
            </div>
            <div className="daybloom-card p-5 space-y-2">
              <BellRing className="w-6 h-6 text-[#d86c97]" />
              <h3 className="font-semibold text-sm">WhatsApp Reminders</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Server-scheduled Meta Cloud API reminders that work even when
                your browser is closed.
              </p>
            </div>
            <div className="sm:col-span-2 daybloom-card p-4 flex items-center gap-3 bg-gradient-to-r from-[#EFF9FF] to-[#FCE4EF]/60">
              <ShieldCheck className="w-5 h-5 text-[#4b9ec4] shrink-0" />
              <p className="text-xs text-[var(--text-main)]">
                Backed by PostgreSQL Row-Level Security so your daily routines,
                reflections, and analytics stay private to you.
              </p>
            </div>
          </div>
        </div>
      </main>
      <FooterSignature />
    </div>
  );
}
