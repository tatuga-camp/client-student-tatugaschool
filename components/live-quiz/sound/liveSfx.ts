// The phone's own sounds for a live quiz: synthesized with Web Audio (no
// files), the same notes as the teacher's screen. No music on phones.

// Only this phone's own tap and result sounds (design 13): the class-wide
// "go" as a question opens plays on the teacher's screen alone.
export type PhoneSound =
  | "tap"
  | "right"
  | "wrong"
  // Play style, this phone only: an item won, an item used, got pranked.
  | "item"
  | "used"
  | "pranked";

/** The slice of AudioContext this file uses (so a test can fake it). */
type ParamLike = {
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
  exponentialRampToValueAtTime(v: number, t: number): unknown;
};
type NodeLike = { connect(to: unknown): unknown };
type ContextLike = {
  currentTime: number;
  state: string;
  destination: unknown;
  resume(): Promise<void> | void;
  close(): Promise<void> | void;
  createGain(): NodeLike & { gain: ParamLike & { value: number } };
  createOscillator(): NodeLike & {
    type: string;
    frequency: ParamLike;
    start(t: number): void;
    stop(t: number): void;
  };
};

function browserContext(): ContextLike | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: new () => ContextLike;
    webkitAudioContext?: new () => ContextLike;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export function createPhoneSfx(makeContext: () => ContextLike | null = browserContext): {
  unlock(): void;
  play(s: PhoneSound): void;
  setMuted(m: boolean): void;
  close(): void;
  /** The audio context exists and is running (audio is unlocked). */
  running(): boolean;
} {
  let ctx: ContextLike | null = null;
  let master: (NodeLike & { gain: { value: number } }) | null = null;
  let muted = false;
  let closed = false;

  function tone(
    freq: number,
    dur: number,
    type: string,
    vol: number,
    when = 0,
    slideTo: number | null = null,
  ) {
    if (!ctx || !master) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  const sounds: Record<PhoneSound, () => void> = {
    tap: () => tone(300, 0.07, "sine", 0.6, 0, 160),
    right: () =>
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, "triangle", 0.35, i * 0.07)),
    wrong: () => tone(220, 0.45, "sine", 0.5, 0, 150),
    item: () =>
      [659, 880, 1175].forEach((f, i) => tone(f, 0.3, "square", 0.18, i * 0.08)),
    used: () => {
      tone(440, 0.18, "sawtooth", 0.2, 0, 1100);
      tone(1100, 0.12, "triangle", 0.25, 0.16);
    },
    pranked: () => {
      tone(392, 0.22, "square", 0.2, 0, 330);
      tone(262, 0.35, "square", 0.2, 0.2, 196);
    },
  };

  return {
    /** Call from a tap: iPhone only starts audio inside a gesture. */
    unlock() {
      if (closed) return;
      try {
        if (!ctx) {
          ctx = makeContext();
          if (ctx) {
            master = ctx.createGain();
            master.gain.value = 0.5;
            master.connect(ctx.destination);
          }
        }
        if (ctx && ctx.state !== "running") void ctx.resume();
      } catch {
        // No audio on this phone: stay silent.
      }
    },
    play(s) {
      if (muted || closed || !ctx) return;
      try {
        // iOS leaves a context "interrupted" after a lock or a call.
        if (ctx.state !== "running") void ctx.resume();
        sounds[s]();
      } catch {
        // A failed note must never break the game screen.
      }
    },
    setMuted(m) {
      muted = m;
    },
    running() {
      return !!ctx && ctx.state === "running";
    },
    close() {
      closed = true;
      try {
        void ctx?.close();
      } catch {
        // Already closed.
      }
      ctx = null;
      master = null;
    },
  };
}
