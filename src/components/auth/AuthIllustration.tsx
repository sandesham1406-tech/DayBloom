"use client";

import React from "react";

export function FloatingPastelBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      aria-hidden="true"
    >
      <div className="absolute -top-16 -left-16 w-72 h-72 rounded-full bg-[#F6B6D2]/40 blur-2xl animate-float-slow" />
      <div className="absolute top-1/4 -right-20 w-80 h-80 rounded-full bg-[#87CEEB]/35 blur-2xl animate-float-reverse" />
      <div className="absolute bottom-10 left-1/4 w-60 h-60 rounded-full bg-[#FCE4EF]/65 blur-2xl animate-float-slow" />
      <div className="absolute bottom-16 right-1/4 w-48 h-48 rounded-full bg-[#E7DDF9]/55 blur-xl animate-float-reverse" />

      {/* Floating sparkles & petals */}
      <svg
        className="absolute top-16 left-[14%] w-7 h-7 text-[#F6B6D2] animate-pulse-soft"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
      </svg>
      <svg
        className="absolute top-1/3 right-[12%] w-6 h-6 text-[#87CEEB] animate-float-slow"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
      <svg
        className="absolute bottom-24 left-[10%] w-6 h-6 text-[#F6B6D2] animate-float-reverse"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <circle cx="12" cy="12" r="6" opacity="0.6" />
      </svg>
      <svg
        className="absolute bottom-28 right-[16%] w-8 h-8 text-[#f4a6b7] animate-pulse-soft"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
      </svg>
    </div>
  );
}

export function AuthPlannerIllustration() {
  return (
    <div className="relative w-full max-w-md mx-auto select-none">
      <svg
        viewBox="0 0 420 340"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto drop-shadow-md"
      >
        {/* Soft background blob */}
        <ellipse cx="210" cy="180" rx="175" ry="130" fill="#FFFFFF" fillOpacity="0.68" />
        <circle cx="80" cy="95" r="32" fill="#FCE4EF" />
        <circle cx="345" cy="245" r="36" fill="#EFF9FF" />

        {/* Planner Card */}
        <rect x="85" y="55" width="250" height="225" rx="26" fill="#FFFFFF" stroke="#F6B6D2" strokeWidth="2.5" />
        <rect x="85" y="55" width="250" height="46" rx="26" fill="url(#cardHeaderGrad)" />
        <rect x="85" y="82" width="250" height="19" fill="url(#cardHeaderGrad)" />

        {/* Header dots */}
        <circle cx="112" cy="78" r="5" fill="#FFFFFF" />
        <circle cx="128" cy="78" r="5" fill="#FFFFFF" fillOpacity="0.7" />
        <rect x="148" y="72" width="110" height="12" rx="6" fill="#FFFFFF" fillOpacity="0.85" />

        {/* Task Row 1 - Completed */}
        <rect x="106" y="118" width="208" height="36" rx="12" fill="#E6F6EB" stroke="#B8E6C1" />
        <circle cx="124" cy="136" r="8" fill="#4F9D69" />
        <path d="M120 136L123 139L129 133" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="142" y="130" width="96" height="6" rx="3" fill="#344054" fillOpacity="0.75" />
        <rect x="142" y="140" width="58" height="4" rx="2" fill="#8291A5" fillOpacity="0.6" />

        {/* Task Row 2 - Husband / Pink */}
        <rect x="106" y="164" width="208" height="36" rx="12" fill="#FCE4EF" stroke="#F6B6D2" />
        <path
          d="M124 188C124 188 116 182.8 116 178C116 175.6 117.9 174 120 174C121.4 174 122.8 174.8 124 176.1C125.2 174.8 126.6 174 128 174C130.1 174 132 175.6 132 178C132 182.8 124 188 124 188Z"
          fill="#E56B99"
        />
        <rect x="142" y="176" width="112" height="6" rx="3" fill="#5E2340" fillOpacity="0.8" />
        <rect x="142" y="186" width="70" height="4" rx="2" fill="#9D5476" fillOpacity="0.65" />

        {/* Task Row 3 - Pending Sky */}
        <rect x="106" y="210" width="208" height="36" rx="12" fill="#EFF9FF" stroke="#B9E5FA" />
        <circle cx="124" cy="228" r="8" fill="#87CEEB" />
        <rect x="142" y="222" width="102" height="6" rx="3" fill="#344054" fillOpacity="0.7" />
        <rect x="142" y="232" width="64" height="4" rx="2" fill="#8291A5" fillOpacity="0.6" />

        {/* Floating Blossom Badge */}
        <g className="animate-float-slow">
          <circle cx="332" cy="96" r="28" fill="#FCE4EF" stroke="#F6B6D2" strokeWidth="2" />
          <text x="332" y="102" textAnchor="middle" fontSize="20">🌸</text>
        </g>

        {/* Floating Score Pill */}
        <g className="animate-float-reverse">
          <rect x="52" y="212" width="84" height="42" rx="16" fill="#FFFFFF" stroke="#87CEEB" strokeWidth="2" />
          <text x="94" y="231" textAnchor="middle" fill="#344054" fontSize="11" fontWeight="700">92% Today</text>
          <text x="94" y="244" textAnchor="middle" fill="#E56B99" fontSize="9" fontWeight="600">Keep blooming</text>
        </g>

        <defs>
          <linearGradient id="cardHeaderGrad" x1="85" y1="55" x2="335" y2="101" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F6B6D2" />
            <stop offset="1" stopColor="#87CEEB" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

export function MobileAuthBannerIllustration() {
  return (
    <div className="lg:hidden flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#FCE4EF]/85 via-white/90 to-[#EFF9FF]/90 dark:from-[#361f33] dark:via-[#23263a] dark:to-[#1d2d42] border border-[#F6B6D2]/70 px-3.5 py-2.5 shadow-xs">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-white/90 dark:bg-slate-800 border border-[#F6B6D2] flex items-center justify-center shrink-0 animate-float-slow">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <rect x="4" y="6" width="28" height="24" rx="6" fill="#FFF" stroke="#F6B6D2" strokeWidth="2" />
            <rect x="4" y="6" width="28" height="8" rx="4" fill="url(#mobHead)" />
            <circle cx="11" cy="19" r="2.2" fill="#4F9D69" />
            <rect x="15.5" y="17.8" width="12" height="2.4" rx="1.2" fill="#344054" fillOpacity="0.65" />
            <circle cx="11" cy="24.5" r="2.2" fill="#E56B99" />
            <rect x="15.5" y="23.3" width="9" height="2.4" rx="1.2" fill="#E56B99" fillOpacity="0.6" />
            <defs>
              <linearGradient id="mobHead" x1="4" y1="6" x2="32" y2="14" gradientUnits="userSpaceOnUse">
                <stop stopColor="#F6B6D2" />
                <stop offset="1" stopColor="#87CEEB" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-[var(--text-main)] truncate">
            Every morning is a fresh bloom 🌸
          </p>
          <p className="text-[10px] text-[var(--text-secondary)] truncate">
            Mon–Sat planner · Guilt-free Sundays
          </p>
        </div>
      </div>
      <span className="shrink-0 rounded-full bg-white/90 dark:bg-slate-800 border border-[#87CEEB] px-2 py-0.5 text-[10px] font-bold text-[#c74f82]">
        DayBloom
      </span>
    </div>
  );
}
