"use client";

import React, { useState } from "react";
import { Eye, EyeOff, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActivityStatus } from "@/types/daybloom";

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "daybloom-card p-5 transition-all duration-200",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "primary"
    | "secondary"
    | "softPink"
    | "softGreen"
    | "softYellow"
    | "ghost"
    | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  children,
  ...props
}: ButtonProps) {
  const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary:
      "bg-gradient-to-r from-[#F6B6D2] to-[#87CEEB] hover:brightness-95 text-[#2c3345] font-semibold shadow-sm",
    secondary:
      "bg-[var(--card)] hover:bg-[var(--muted)] text-[var(--text-main)] border border-[var(--border-soft)] font-medium",
    softPink:
      "bg-[#FCE4EF] hover:bg-[#F6B6D2] text-[#6d1f42] font-semibold border border-[#f4b3d0]",
    softGreen:
      "bg-[#E3F6E8] hover:bg-[#B8E6C1] text-[#1e5b32] font-semibold border border-[#9fdcb0]",
    softYellow:
      "bg-[#FEF3D1] hover:bg-[#F8D98A] text-[#6b4e0b] font-semibold border border-[#f3cf75]",
    ghost:
      "bg-transparent hover:bg-[var(--muted)] text-[var(--text-secondary)] hover:text-[var(--text-main)]",
    danger:
      "bg-[#F4A6B7] hover:bg-[#ee8fa5] text-[#6d192f] font-semibold border border-[#ea8da2]",
  };

  const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
    sm: "h-8 px-3 text-xs rounded-xl",
    md: "h-10 px-4 text-sm rounded-xl",
    lg: "h-11 px-5 text-sm rounded-2xl",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6B6D2]",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--card)] px-3.5 text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[#F6B6D2]",
        className
      )}
      {...props}
    />
  );
}

export function PasswordInput({
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        type={visible ? "text" : "password"}
        className={cn(
          "w-full h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--card)] px-3.5 pr-10 text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[#F6B6D2]",
          className
        )}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--muted)] cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-xl border border-[var(--border-soft)] bg-[var(--card)] px-3.5 py-2.5 text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[#F6B6D2]",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--card)] px-3 text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[#F6B6D2]",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function StatusBadge({
  status,
  completionPct,
}: {
  status: ActivityStatus;
  completionPct?: number;
}) {
  const styles: Record<ActivityStatus, { bg: string; label: string }> = {
    completed: {
      bg: "bg-[var(--status-completed)] text-[var(--status-completed-ink)]",
      label: "Completed",
    },
    missed: {
      bg: "bg-[var(--status-missed)] text-[var(--status-missed-ink)]",
      label: "Missed",
    },
    partially_completed: {
      bg: "bg-[var(--status-partial)] text-[var(--status-partial-ink)]",
      label:
        completionPct !== undefined
          ? `Partial (${Math.round(completionPct)}%)`
          : "Partially Completed",
    },
    pending: {
      bg: "bg-[var(--status-pending)] text-[var(--status-pending-ink)]",
      label: "Pending",
    },
    cancelled: {
      bg: "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
      label: "Cancelled",
    },
  };

  const info = styles[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        info.bg
      )}
    >
      {info.label}
    </span>
  );
}

export function ProgressRing({
  percentage,
  size = 112,
  strokeWidth = 10,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="daybloomRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F6B6D2" />
            <stop offset="100%" stopColor="#87CEEB" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-soft)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#daybloomRing)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold text-[var(--text-main)]">
          {Math.round(clamped)}%
        </span>
        <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
          Today
        </span>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={cn(
          "w-full rounded-t-3xl sm:rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] shadow-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-[var(--text-main)]">
              {title}
            </h3>
            {subtitle ? (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--text-main)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
