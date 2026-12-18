export function getAllowedEmails(): string[] {
  const raw = process.env.ALLOWED_USER_EMAILS?.trim() ?? "";
  if (!raw) return [];
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Checks whether an email is permitted to access this private DayBloom instance.
 * When ALLOWED_USER_EMAILS is unset/empty, access defaults to open.
 * When configured (comma-separated emails), ONLY listed emails are permitted.
 */
export function isEmailAllowed(email: string | null | undefined): boolean {
  const allowed = getAllowedEmails();
  if (allowed.length === 0) return true;
  if (!email) return false;
  return allowed.includes(email.trim().toLowerCase());
}

export function isPrivateModeEnabled(): boolean {
  return (
    getAllowedEmails().length > 0 ||
    process.env.NEXT_PUBLIC_PRIVATE_MODE === "true"
  );
}
