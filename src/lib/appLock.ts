"use client";

const PIN_ENABLED_KEY = "rupitrack_pin_enabled";
const PIN_HASH_KEY = "rupitrack_pin_hash";
const PIN_SALT_KEY = "rupitrack_pin_salt";
const LOCK_FLAG_KEY = "rupitrack_app_locked";
const FAILED_ATTEMPTS_KEY = "rupitrack_pin_failed_attempts";
const LOCKOUT_UNTIL_KEY = "rupitrack_pin_lockout_until";

export const APP_LOCK_EVENT = "rupitrack:lock-state-changed";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function notifyLockStateChanged(): void {
  if (!isBrowser()) return;
  window.dispatchEvent(new Event(APP_LOCK_EVENT));
}

function generateSalt(): string {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `salt_${Math.random().toString(36).slice(2, 12)}`;
}

async function computePinDigest(pin: string, salt: string): Promise<string> {
  const normalized = pin.trim();
  const payload = `rupitrack_v2:${salt}:${normalized}`;

  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(payload);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // Fallback non-reversible mix (bukan plaintext)
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a:${(h >>> 0).toString(16)}`;
}

export function isPinConfigured(): boolean {
  if (!isBrowser()) return false;
  return (
    window.localStorage.getItem(PIN_ENABLED_KEY) === "true" &&
    Boolean(window.localStorage.getItem(PIN_HASH_KEY)) &&
    Boolean(window.localStorage.getItem(PIN_SALT_KEY))
  );
}

export async function saveAppPin(pin: string): Promise<void> {
  if (!isBrowser()) return;
  const salt = generateSalt();
  const hashed = await computePinDigest(pin, salt);
  window.localStorage.setItem(PIN_SALT_KEY, salt);
  window.localStorage.setItem(PIN_HASH_KEY, hashed);
  window.localStorage.setItem(PIN_ENABLED_KEY, "true");
  resetPinAttempts();
  notifyLockStateChanged();
}

export function clearAppPin(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(PIN_HASH_KEY);
  window.localStorage.removeItem(PIN_SALT_KEY);
  window.localStorage.setItem(PIN_ENABLED_KEY, "false");
  resetPinAttempts();
  notifyLockStateChanged();
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  if (!isBrowser()) return false;
  const storedHash = window.localStorage.getItem(PIN_HASH_KEY);
  const salt = window.localStorage.getItem(PIN_SALT_KEY);
  if (!storedHash || !salt) return false;
  const candidate = await computePinDigest(pin, salt);
  return candidate === storedHash;
}

export function setAppLocked(locked: boolean): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(LOCK_FLAG_KEY, locked ? "true" : "false");
  notifyLockStateChanged();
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