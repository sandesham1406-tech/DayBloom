import { NextResponse } from "next/server";
import { isEmailAllowed } from "@/lib/server/access";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function requireAuthenticatedUser() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      error: NextResponse.json(
        {
          error:
            "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
        },
        { status: 503 }
      ),
      supabase: null,
      user: null,
    };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      supabase: null,
      user: null,
    };
  }

  if (!isEmailAllowed(user.email)) {
    return {
      error: NextResponse.json(
        {
          error:
            "Access denied: this DayBloom workspace is restricted to private members.",
        },
        { status: 403 }
      ),
      supabase: null,
      user: null,
    };
  }

  return { error: null, supabase, user };
}
