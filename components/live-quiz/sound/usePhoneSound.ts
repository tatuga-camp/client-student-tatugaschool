import { useCallback, useEffect, useState } from "react";
import { createPhoneSfx, type PhoneSound } from "./liveSfx";

const MUTED_KEY = "live-quiz:muted";

// One engine for the whole page: the join screen unlocks it with a tap and
// the play screen then uses the same unlocked context.
let shared: ReturnType<typeof createPhoneSfx> | null = null;
function engine() {
  if (!shared) shared = createPhoneSfx();
  return shared;
}

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Call from a tap (join button, name tap, password submit). */
export function unlockPhoneSound(): void {
  engine().unlock();
}

export function usePhoneSound(): {
  play(s: PhoneSound): void;
  unlock(): void;
  /** Whether audio is unlocked and running. */
  running(): boolean;
  muted: boolean;
  setMuted(m: boolean): void;
} {
  // Read after mount so the static render and the first client render match.
  const [muted, setMutedState] = useState(false);
  useEffect(() => {
    const m = readMuted();
    setMutedState(m);
    engine().setMuted(m);
  }, []);

  const setMuted = useCallback((m: boolean) => {
    setMutedState(m);
    engine().setMuted(m);
    try {
      window.localStorage.setItem(MUTED_KEY, m ? "1" : "0");
    } catch {
      // Private mode: the choice lasts until the page closes.
    }
  }, []);
  const play = useCallback((s: PhoneSound) => engine().play(s), []);
  const unlock = useCallback(() => engine().unlock(), []);
  const running = useCallback(() => engine().running(), []);
  return { play, unlock, running, muted, setMuted };
}
