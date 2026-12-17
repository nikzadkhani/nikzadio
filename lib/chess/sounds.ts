/**
 * Small move sounds made with Web Audio, so there are no sound files to ship. Does nothing
 * where Web Audio isn't available (old browsers, tests).
 */
export type SoundKind = "move" | "capture" | "check" | "end";

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext);
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  return ctx;
}

/** Browsers start audio suspended until a click or key press. Call this from one. */
export function unlockSound() {
  const c = context();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
}

function tone(
  c: AudioContext,
  at: number,
  freq: number,
  len: number,
  type: OscillatorType,
  gain: number
) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.6, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  osc.connect(g).connect(c.destination);
  osc.start(at);
  osc.stop(at + len + 0.02);
}

export function playSound(kind: SoundKind) {
  const c = context();
  if (!c || c.state !== "running") return;
  const t = c.currentTime;
  switch (kind) {
    case "move":
      tone(c, t, 520, 0.07, "triangle", 0.18);
      break;
    case "capture":
      tone(c, t, 340, 0.06, "triangle", 0.2);
      tone(c, t + 0.05, 250, 0.09, "triangle", 0.2);
      break;
    case "check":
      tone(c, t, 660, 0.09, "sine", 0.14);
      tone(c, t + 0.09, 880, 0.12, "sine", 0.14);
      break;
    case "end":
      tone(c, t, 523, 0.15, "sine", 0.12);
      tone(c, t + 0.14, 392, 0.25, "sine", 0.12);
      break;
  }
}
