"use client";

export type CatatSoundCue =
  | "tap"
  | "mic_start"
  | "mic_stop"
  | "scan_lock"
  | "save_success"
  | "coin_drop"
  | "warning"
  | "error";

const MUTE_KEY = "rupitrack_sound_muted";

let audioCtx: AudioContext | null = null;

export function isCatatSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setCatatSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Abaikan error storage
  }
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined" || isCatatSoundMuted()) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;

  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    duration: number;
    delay?: number;
    gainPeak?: number;
    type?: OscillatorType;
  }
) {
  const start = ctx.currentTime + (opts.delay ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(opts.freq, start);
  if (opts.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, opts.endFreq),
      start + opts.duration
    );
  }

  const peak = opts.gainPeak ?? 0.08;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + opts.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + opts.duration + 0.02);
}

export function playCatatSound(
  cue: CatatSoundCue,
  options?: { personaId?: string; streakDays?: number }
): void {
  const ctx = getContext();
  if (!ctx) return;

  const personaId = options?.personaId ?? "warm";
  const streakBoost = Math.min(6, Math.max(0, options?.streakDays ?? 0)) * 18;
  const personaScale =
    personaId === "cyber"
      ? 1.12
      : personaId === "mint"
        ? 0.94
        : personaId === "sakura"
          ? 1.06
          : 1;

  switch (cue) {
    case "tap":
      playTone(ctx, {
        freq: 520 * personaScale,
        endFreq: 340 * personaScale,
        duration: 0.045,
        gainPeak: 0.045,
        type: "triangle",
      });
      break;
    case "mic_start":
      playTone(ctx, {
        freq: 440,
        endFreq: 660,
        duration: 0.11,
        gainPeak: 0.06,
      });
      break;
    case "mic_stop":
      playTone(ctx, {
        freq: 620,
        endFreq: 390,
        duration: 0.12,
        gainPeak: 0.06,
      });
      break;
    case "scan_lock":
      playTone(ctx, {
        freq: 880,
        duration: 0.05,
        gainPeak: 0.05,
        type: "sine",
      });
      playTone(ctx, {
        freq: 1174,
        duration: 0.07,
        delay: 0.06,
        gainPeak: 0.05,
        type: "sine",
      });
      break;
    case "save_success":
      playTone(ctx, {
        freq: 523.25 * personaScale,
        duration: 0.12,
        gainPeak: 0.07,
        type: "triangle",
      });
      playTone(ctx, {
        freq: 659.25 * personaScale,
        duration: 0.14,
        delay: 0.08,
        gainPeak: 0.07,
        type: "triangle",
      });
      playTone(ctx, {
        freq: 783.99 * personaScale,
        duration: 0.22,
        delay: 0.16,
        gainPeak: 0.075,
        type: "sine",
      });
      break;
    case "coin_drop":
      playTone(ctx, {
        freq: 987.77 + streakBoost,
        duration: 0.09,
        gainPeak: 0.065,
        type: "sine",
      });
      playTone(ctx, {
        freq: 1318.5 + streakBoost,
        duration: 0.2,
        delay: 0.075,
        gainPeak: 0.06,
        type: "triangle",
      });
      break;
    case "warning":
      playTone(ctx, {
        freq: 330,
        duration: 0.12,
        gainPeak: 0.06,
        type: "sawtooth",
      });
      playTone(ctx, {
        freq: 293.66,
        duration: 0.14,
        delay: 0.14,
        gainPeak: 0.055,
        type: "sawtooth",
      });
      break;
    case "error":
      playTone(ctx, {
        freq: 190,
        endFreq: 130,
        duration: 0.18,
        gainPeak: 0.07,
        type: "triangle",
      });
      break;
  }
}