import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_REDIRECT_PATH, getSafeRedirectPath } from "@/lib/safe-redirect";

test("getSafeRedirectPath keeps same-origin relative paths with their query", () => {
  assert.equal(getSafeRedirectPath("/avis/3f2b8c1e-1d2a-4c5b-9e8f-0a1b2c3d4e5f"), "/avis/3f2b8c1e-1d2a-4c5b-9e8f-0a1b2c3d4e5f");
  assert.equal(getSafeRedirectPath("/portefeuille?tab=history"), "/portefeuille?tab=history");
  assert.equal(getSafeRedirectPath("/home#top"), "/home#top");
  assert.equal(getSafeRedirectPath("/"), "/");
  assert.equal(getSafeRedirectPath(["/watchlist", "/other"]), "/watchlist");
});

test("getSafeRedirectPath falls back to /home for missing or empty values", () => {
  assert.equal(DEFAULT_REDIRECT_PATH, "/home");
  assert.equal(getSafeRedirectPath(null), "/home");
  assert.equal(getSafeRedirectPath(undefined), "/home");
  assert.equal(getSafeRedirectPath(""), "/home");
  assert.equal(getSafeRedirectPath([]), "/home");
  assert.equal(getSafeRedirectPath("x".repeat(3000)), "/home");
});

test("getSafeRedirectPath rejects absolute and protocol-relative URLs", () => {
  assert.equal(getSafeRedirectPath("//evil.com"), "/home");
  assert.equal(getSafeRedirectPath("//evil.com/avis/1"), "/home");
  assert.equal(getSafeRedirectPath("https://evil.com"), "/home");
  assert.equal(getSafeRedirectPath("http://evil.com/home"), "/home");
  assert.equal(getSafeRedirectPath("evil.com"), "/home");
  assert.equal(getSafeRedirectPath("home"), "/home");
});

test("getSafeRedirectPath rejects backslash and control-char tricks", () => {
  assert.equal(getSafeRedirectPath("/\\evil.com"), "/home");
  assert.equal(getSafeRedirectPath("\\\\evil.com"), "/home");
  assert.equal(getSafeRedirectPath("/\t/evil.com"), "/home");
  assert.equal(getSafeRedirectPath("/\n/evil.com"), "/home");
  assert.equal(getSafeRedirectPath(" /home"), "/home");
});

test("getSafeRedirectPath rejects javascript: and data: URLs", () => {
  assert.equal(getSafeRedirectPath("javascript:alert(1)"), "/home");
  assert.equal(getSafeRedirectPath("JavaScript:alert(1)"), "/home");
  assert.equal(getSafeRedirectPath("data:text/html,<script>alert(1)</script>"), "/home");
});

test("getSafeRedirectPath rejects /auth paths (login loop) unless allowed", () => {
  assert.equal(getSafeRedirectPath("/auth/login"), "/home");
  assert.equal(getSafeRedirectPath("/auth/login?next=/home"), "/home");
  assert.equal(getSafeRedirectPath("/auth"), "/home");
  assert.equal(getSafeRedirectPath("/auth/reset-password"), "/home");
  assert.equal(getSafeRedirectPath("/avis/../auth/login"), "/home");
  assert.equal(
    getSafeRedirectPath("/auth/reset-password", { allowedAuthPaths: ["/auth/reset-password"] }),
    "/auth/reset-password",
  );
  assert.equal(getSafeRedirectPath("/auth/login", { allowedAuthPaths: ["/auth/reset-password"] }), "/home");
  // /authors is not under /auth.
  assert.equal(getSafeRedirectPath("/authors"), "/authors");
});

test("getSafeRedirectPath honours a custom fallback", () => {
  assert.equal(getSafeRedirectPath("//evil.com", { fallback: "/auth/login" }), "/auth/login");
});
