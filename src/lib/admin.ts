import "server-only";

/**
 * shortcut: email allowlist instead of a real role system, acceptable while
 * only 2 admin accounts exist. Upgrade to a role/claim if that grows.
 */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const allowlist = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowlist.includes(email.trim().toLowerCase());
}
