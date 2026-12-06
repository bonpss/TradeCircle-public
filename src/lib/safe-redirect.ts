/**
 * Open-redirect guard for `?next=` style params (login, auth callback).
 * Pure logic, no I/O, unit-tested in safe-redirect.test.ts.
 *
 * A value is accepted only if it is a same-origin relative path:
 *  - starts with exactly one "/" (rejects "//evil.com", protocol-relative)
 *  - contains no backslash (browsers treat "/\evil.com" like "//evil.com")
 *  - contains no ASCII control char / whitespace (e.g. "/\t/evil.com")
 *  - still resolves to the same origin once parsed by the URL parser
 *  - does not point back into /auth (login loop), unless explicitly allowed
 */

export const DEFAULT_REDIRECT_PATH = "/home";

const PROBE_ORIGIN = "http://tracle.invalid";

export function getSafeRedirectPath(
  raw: string | string[] | null | undefined,
  options: { fallback?: string; allowedAuthPaths?: readonly string[] } = {},
): string {
  const fallback = options.fallback ?? DEFAULT_REDIRECT_PATH;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return fallback;

  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\")) return fallback;
  if (/[\u0000-\u0020\u007f]/.test(value)) return fallback;

  let parsed: URL;
  try {
    parsed = new URL(value, PROBE_ORIGIN);
  } catch {
    return fallback;
  }
  if (parsed.origin !== PROBE_ORIGIN) return fallback;

  const pathname = parsed.pathname;
  if (pathname === "/auth" || pathname.startsWith("/auth/")) {
    if (!options.allowedAuthPaths?.includes(pathname)) return fallback;
  }

  return `${pathname}${parsed.search}${parsed.hash}`;
}
