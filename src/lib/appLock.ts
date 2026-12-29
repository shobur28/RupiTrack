"use client";

const PIN_ENABLED_KEY = "rupitrack_pin_enabled";
const PIN_HASH_KEY = "rupitrack_pin_hash";
const LOCK_FLAG_KEY = "rupitrack_app_locked";
const FAILED_ATTEMPTS_KEY = "rupitrack_pin_failed_attempts";
const LOCKOUT_UNTIL_KEY = "rupitrack_pin_lockout_until";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export async function hashPin(pin: string): Promise<string> {
  const normalized = pin.trim();
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(`rupitrack_v1:${normalized}`);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `fallback:${normalized}`;
}

export function isPinConfigured(): boolean {
  if (!isBrowser()) return false;
  return (
    window.localStorage.getItem(PIN_ENABLED_KEY) === "true" &&
    Boolean(window.localStorage.getItem(PIN_HASH_KEY))
  );
}

export async function saveAppPin(pin: string): Promise<void> {
  if (!isBrowser()) return;
  const hashed = await hashPin(pin);
  window.localStorage.setItem(PIN_HASH_KEY, hashed);
  window.localStorage.setItem(PIN_ENABLED_KEY, "true");
  resetPinAttempts();
}

export function clearAppPin(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(PIN_HASH_KEY);
  window.localStorage.setItem(PIN_ENABLED_KEY, "false");
  resetPinAttempts();
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  if (!isBrowser()) return false;
  const stored = window.localStorage.getItem(PIN_HASH_KEY);
  if (!stored) return false;
  const candidate = await hashPin(pin);
  return candidate === stored;
}

export function setAppLocked(locked: boolean): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(LOCK_FLAG_KEY, locked ? "true" : "false");
}

export function isAppLocked(): boolean {
  if (!isBrowser()) return false;
  return window.localStorage.getItem(LOCK_FLAG_KEY) === "true";
}

export function getFailedPinAttempts(): number {
  if (!isBrowser()) return 0;
  return Number(window.localStorage.getItem(FAILED_ATTEMPTS_KEY) || "0") || 0;
}

export function getLockoutRemainingSeconds(nowMs: number): number {
  if (!isBrowser()) return 0;
  const until =
    Number(window.localStorage.getItem(LOCKOUT_UNTIL_KEY) || "0") || 0;
  if (until <= nowMs) return 0;
  return Math.ceil((until - nowMs) / 1000);
}

export function recordFailedPinAttempt(nowMs: number): {
  attempts: number;
  lockoutSeconds: number;
} {
  if (!isBrowser()) return { attempts: 0, lockoutSeconds: 0 };
  const nextAttempts = getFailedPinAttempts() + 1;
  window.localStorage.setItem(FAILED_ATTEMPTS_KEY, String(nextAttempts));

  let lockoutSeconds = 0;
  if (nextAttempts >= 5) {
    lockoutSeconds = 30;
    window.localStorage.setItem(
      LOCKOUT_UNTIL_KEY,
      String(nowMs + lockoutSeconds * 1000)
    );
  }
  return { attempts: nextAttempts, lockoutSeconds };
}

export function resetPinAttempts(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(FAILED_ATTEMPTS_KEY);
  window.localStorage.removeItem(LOCKOUT_UNTIL_KEY);
}
