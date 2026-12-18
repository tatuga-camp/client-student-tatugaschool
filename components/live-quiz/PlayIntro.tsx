import { useEffect, useState } from "react";
import type { Language } from "../../interfaces";
import type { LiveState } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { questionLabel } from "./playPrank";

// The teacher's screen counts 3 · 2 · 1 at this pace; the phone follows.
const STEP_MS = 900;

/**
 * "Question 4 of 12" and a 3 · 2 · 1 count. The teacher's screen moves the
 * game on; the count just stops at 1 if that takes longer. Remount it per
 * question (key) so each intro counts from 3.
 */
export function PlayIntro({ state, lang }: { state: LiveState; lang: Language }) {
  const [count, setCount] = useState(3);
  useEffect(() => {
    if (count <= 1) return;
    const id = window.setTimeout(() => setCount((c) => c - 1), STEP_MS);
    return () => window.clearTimeout(id);
  }, [count]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 pb-6 text-center text-white">
      <span className="rounded-full border border-white/25 bg-white/15 px-3 py-1 text-sm font-bold">
        {questionLabel(state, lang, true)}
      </span>
      <b className="text-xl">{t.getReady(lang)}</b>
      <span
        key={count}
        aria-live="polite"
        className="lq-pop text-[96px] font-bold leading-none tabular-nums"
      >
        {count}
      </span>
    </div>
  );
}
