import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";
import { RestDayCard } from "@/components/dashboard/RestDayCard";

vi.mock("@/lib/server/auth", () => ({
  requireAuthenticatedUser: vi.fn().mockResolvedValue({
    error: null,
    user: { id: "user-123", email: "bhondhuu@example.com" },
    supabase: {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: null }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      }),
    },
  }),
}));

describe("API Route Validation & Security", () => {
  it("rejects marking an activity missed without a reason category or written explanation", async () => {
    const { POST } = await import("@/app/api/completions/route");
    const req = new Request("http://localhost/api/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        schedule_id: "11111111-1111-4111-8111-111111111111",
        status: "missed",
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/reason/i);
  });

  it("rejects rescheduling an activity onto Sunday", async () => {
    const { POST } = await import("@/app/api/schedules/route");
    const req = new Request("http://localhost/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reschedule",
        schedule_id: "11111111-1111-4111-8111-111111111111",
        target_date: "2026-12-20", // Sunday
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/sunday/i);
  });

  it("rejects unauthorized cron reminder dispatch calls without CRON_SECRET", async () => {
    process.env.CRON_SECRET = "super-secret-cron-token";
    const { GET } = await import("@/app/api/cron/dispatch-reminders/route");
    const req = new Request("http://localhost/api/cron/dispatch-reminders", {
      headers: { authorization: "Bearer wrong-token" },
    });
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("enforces private email allowlist when ALLOWED_USER_EMAILS is configured", async () => {
    process.env.ALLOWED_USER_EMAILS = "dhaa@example.com, bhondhuu@example.com";
    const { isEmailAllowed } = await import("@/lib/server/access");
    expect(isEmailAllowed("Bhondhuu@Example.com")).toBe(true);
    expect(isEmailAllowed("stranger@example.com")).toBe(false);

    const { POST } = await import("@/app/api/auth/check-access/route");
    const deniedRes = await POST(
      new Request("http://localhost/api/auth/check-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "stranger@example.com" }),
      })
    );
    expect(deniedRes.status).toBe(403);

    const allowedRes = await POST(
      new Request("http://localhost/api/auth/check-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "dhaa@example.com" }),
      })
    );
    expect(allowedRes.status).toBe(200);
    delete process.env.ALLOWED_USER_EMAILS;
  });

  it("renders the Sunday RestDayCard peacefully with the required rest-day message", () => {
    render(
      React.createElement(RestDayCard, {
        userName: "Bhondhuu",
        dateDisplay: "December 20, 2026",
        timeDisplay: "10:00 AM",
      })
    );
    expect(
      screen.getByText(/Sunday is yours\. Take a breath, recharge, and enjoy your day\./i)
    ).toBeInTheDocument();
  });
});
