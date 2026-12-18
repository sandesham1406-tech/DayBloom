import { NextResponse } from "next/server";
import { z } from "zod";
import { isEmailAllowed } from "@/lib/server/access";

const checkSchema = z.object({
  email: z.string().email(),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = checkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { allowed: false, error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const allowed = isEmailAllowed(parsed.data.email);
  if (!allowed) {
    return NextResponse.json(
      {
        allowed: false,
        error:
          "This DayBloom workspace is private and restricted to authorized members only.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json({ allowed: true });
}
