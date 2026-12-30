"use client";

import { APP_LOCK_EVENT } from "@/lib/appLock";

const PIN_PROMPT_SEEN_PREFIX = "rupitrack_pin_prompt_seen_v1_";
const PENDING_PIN_SETUP_PREFIX = "rupitrack_pending_pin_setup_v1_";

export function markPinPromptSeen(userId?: string | null) {
  if (typeof window === "undefined") return;
  try {
    const key = `${PIN_PROMPT_SEEN_PREFIX}${userId || "anon"}`;
    sessionStorage.setItem(key, "1");
    localStorage.setItem(key, "1");
  } catch {
    // ignore storage errors
  }
}

export function hasSeenPinPrompt(userId?: string | null): boolean {
  if (typeof window === "undefined") return false;
  try {
    const key = `${PIN_PROMPT_SEEN_PREFIX}${userId || "anon"}`;
    return sessionStorage.getItem(key) === "1" || localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function setPendingPinSetupForUser(userId: string, pending: boolean) {
  if (typeof window === "undefined" || !userId) return;
  try {
    const key = `${PENDING_PIN_SETUP_PREFIX}${userId}`;
    if (pending) {
      localStorage.setItem(key, "1");
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function consumePendingPinSetup(userId?: string | null): boolean {
  if (typeof window === "undefined" || !userId) return false;
  try {
    const key = `${PENDING_PIN_SETUP_PREFIX}${userId}`;
    const isPending = localStorage.getItem(key) === "1";
    if (isPending) {
      localStorage.removeItem(key);
    }
    return isPending;
  } catch {
    return false;
  }
}

export function notifyAppLockChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(APP_LOCK_EVENT));
}