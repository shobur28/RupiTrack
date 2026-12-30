const PIN_RECORD_KEY = "rupitrack_pin_record_v1";
const LEGACY_PIN_KEYS = ["rupitrack_app_pin", "rupitrack_pin_hash"];
const LOCKED_FLAG_KEY = "rupitrack_app_locked_v1";
const MAX_ATTEMPTS = 5;
const BASE_LOCKOUT_MS = 30_000;

export const APP_LOCK_EVENT = "rupitrack:app-lock-sync";

interface PinRecord {
  saltHex: string;
  hashHex: string;
  iterations: number;
  failedAttempts: number;
  lockoutUntil: number;
}

// Disimpan di memori saja: otomatis terhapus saat kill app / cold start
let sessionUnlocked = false;

const hasBrowserStorage = () =>
  typeof window !== "undefined" && typeof window.localStorage !== "undefined";

const emitLockSyncEvent = () => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(APP_LOCK_EVENT));
};

const bytesToHex = (bytes: Uint8Array) =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

const hexToBytes = (hex: string) => {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
};

const timingSafeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

async function derivePinHash(
  pin: string,
  saltHex: string,
  iterations = 120_000
): Promise<string> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    throw new Error("Web Crypto tidak tersedia di browser ini.");
  }
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: hexToBytes(saltHex),
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function readPinRecord(): PinRecord | null {
  if (!hasBrowserStorage()) return null;
  try {
    const raw = window.localStorage.getItem(PIN_RECORD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinRecord>;
    if (
      typeof parsed.saltHex === "string" &&
      typeof parsed.hashHex === "string" &&
      typeof parsed.iterations === "number"
    ) {
      return {
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        iterations: parsed.iterations,
        failedAttempts: Number(parsed.failedAttempts || 0),
        lockoutUntil: Number(parsed.lockoutUntil || 0),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writePinRecord(record: PinRecord) {
  if (!hasBrowserStorage()) return;
  window.localStorage.setItem(PIN_RECORD_KEY, JSON.stringify(record));
}

export function isPinConfigured(): boolean {
  return readPinRecord() !== null;
}

export async function saveAppPin(pin: string): Promise<void> {
  if (!/^\d{6}$/.test(pin)) {
    throw new Error("PIN harus 6 digit angka.");
  }
  const saltBytes = new Uint8Array(16);
  window.crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const iterations = 120_000;
  const hashHex = await derivePinHash(pin, saltHex, iterations);

  writePinRecord({
    saltHex,
    hashHex,
    iterations,
    failedAttempts: 0,
    lockoutUntil: 0,
  });

  sessionUnlocked = true;
  if (hasBrowserStorage()) {
    window.localStorage.setItem(LOCKED_FLAG_KEY, "false");
    for (const k of LEGACY_PIN_KEYS) {
      window.localStorage.removeItem(k);
    }
  }
  emitLockSyncEvent();
}

export function clearAppPin(): void {
  sessionUnlocked = false;
  if (!hasBrowserStorage()) return;
  window.localStorage.removeItem(PIN_RECORD_KEY);
  window.localStorage.removeItem(LOCKED_FLAG_KEY);
  for (const k of LEGACY_PIN_KEYS) {
    window.localStorage.removeItem(k);
  }
  emitLockSyncEvent();
}

export function isSessionUnlocked(): boolean {
  return sessionUnlocked;
}

export function setAppLocked(locked: boolean): void {
  sessionUnlocked = !locked;
  if (hasBrowserStorage()) {
    window.localStorage.setItem(LOCKED_FLAG_KEY, locked ? "true" : "false");
  }
  emitLockSyncEvent();
}

export function getLockoutRemainingSeconds(nowMs = Date.now()): number {
  const rec = readPinRecord();
  if (!rec || !rec.lockoutUntil) return 0;
  const remainingMs = Math.max(0, rec.lockoutUntil - nowMs);
  return Math.ceil(remainingMs / 1000);
}

export function recordFailedPinAttempt(nowMs = Date.now()): {
  attempts: number;
  lockoutSeconds: number;
} {
  const rec = readPinRecord();
  if (!rec) {
    return { attempts: 0, lockoutSeconds: 0 };
  }

  const nextAttempts = rec.failedAttempts + 1;
  const shouldLockout = nextAttempts >= MAX_ATTEMPTS;
  const lockoutUntil = shouldLockout
    ? nowMs +
      BASE_LOCKOUT_MS *
        Math.pow(2, Math.floor((nextAttempts - MAX_ATTEMPTS) / 2))
    : 0;

  writePinRecord({
    ...rec,
    failedAttempts: nextAttempts,
    lockoutUntil,
  });
  emitLockSyncEvent();

  return {
    attempts: nextAttempts,
    lockoutSeconds: shouldLockout
      ? Math.max(1, Math.ceil((lockoutUntil - nowMs) / 1000))
      : 0,
  };
}

export function resetPinAttempts(): void {
  const rec = readPinRecord();
  if (!rec) return;
  writePinRecord({
    ...rec,
    failedAttempts: 0,
    lockoutUntil: 0,
  });
  emitLockSyncEvent();
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  const rec = readPinRecord();
  if (!rec) {
    sessionUnlocked = true;
    return true;
  }

  const now = Date.now();
  if (rec.lockoutUntil > now) {
    return false;
  }

  const candidateHash = await derivePinHash(pin, rec.saltHex, rec.iterations);
  const valid = timingSafeEqual(candidateHash, rec.hashHex);

  if (valid) {
    writePinRecord({
      ...rec,
      failedAttempts: 0,
      lockoutUntil: 0,
    });
    sessionUnlocked = true;
    if (hasBrowserStorage()) {
      window.localStorage.setItem(LOCKED_FLAG_KEY, "false");
    }
    emitLockSyncEvent();
    return true;
  }

  return false;
}