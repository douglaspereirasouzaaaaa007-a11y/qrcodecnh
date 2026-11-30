/**
 * Server-only auth utilities: password hashing, session tokens, cookies.
 * Import ONLY in server functions / middleware (never in client components).
 */
import crypto from "node:crypto";
import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";

export const SESSION_COOKIE = "drv_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// ─── Password (PBKDF2-SHA512, 100k iterations) ────────────────────────────────

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, salt, 100_000, 64, "sha512")
    .toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [salt, hash] = stored.split(":");
    const computed = crypto
      .pbkdf2Sync(password, salt, 100_000, 64, "sha512")
      .toString("hex");
    return crypto.timingSafeEqual(
      Buffer.from(hash, "hex"),
      Buffer.from(computed, "hex"),
    );
  } catch {
    return false;
  }
}

// ─── Session helpers ─────────────────────────────────────────────────────────

export function generateSessionId(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function sessionExpiry(): string {
  return new Date(Date.now() + SESSION_TTL_MS).toISOString();
}

export function isSessionExpired(expires_at: string): boolean {
  return new Date(expires_at) < new Date();
}

// ─── Cookie helpers (server-side only) ───────────────────────────────────────

export function getSessionCookie(): string | undefined {
  try {
    return getCookie(SESSION_COOKIE) ?? undefined;
  } catch {
    return undefined;
  }
}

export function setSessionCookie(sessionId: string): void {
  setCookie(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: SESSION_TTL_MS / 1000,
    path: "/",
  });
}

export function clearSessionCookie(): void {
  deleteCookie(SESSION_COOKIE, { path: "/" });
}
