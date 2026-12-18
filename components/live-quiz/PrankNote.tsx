import { useEffect, useState } from "react";
import type { Language } from "../../interfaces";
import type { LiveItemEvent } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { ITEM_STYLE } from "./itemStyle";
import { LiveAvatar } from "./LiveAvatar";
import { formatPoints } from "./playItem";
import { countedScore, notePoints, prankText } from "./playPrank";

const COUNT_MS = 900;
/** The note leaves by itself after this long. */
export const NOTE_MS = 7000;

/** Runs a number from `from` to `to`; straight to `to` for reduced motion. */
function useCount(from: number, to: number, run: boolean): number {
  const [value, setValue] = useState(from);
  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!run || reduced || from === to) {
      setValue(to);
      return;
    }
    setValue(from);
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / COUNT_MS);
      setValue(countedScore(from, to, p));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to, run]);
  return value;
}

/**
 * A note that slides in when a classmate pranks this player: who did what,
 * the sad mascot (a still photo for photo students) and, for steal and swap,
 * the score counting to its new value. Tap OK, or it leaves by itself.
 */
export function PrankNote({
  event,
  onDone,
  lang,
}: {
  event: LiveItemEvent;
  onDone: () => void;
  lang: Language;
}) {
  const style = ITEM_STYLE[event.kind];
  const points = notePoints(event);
  const shown = useCount(event.to.before, event.to.after, points);

  useEffect(() => {
    const id = window.setTimeout(onDone, NOTE_MS);
    return () => window.clearTimeout(id);
  }, [event.id, onDone]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="lq-drop pointer-events-none fixed inset-x-0 top-14 z-40 mx-auto flex w-full max-w-md justify-center px-3"
    >
      <div
        style={{ backgroundColor: style.bg, borderColor: style.color }}
        className="pointer-events-auto flex w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 shadow-lg"
      >
        <LiveAvatar
          photo={event.to.photo}
          name={event.to.name}
          size={52}
          mood="sad"
          id={event.to.playerId}
        />
        <div className="min-w-0 flex-1 text-icon-color">
          <p
            style={{ color: style.color }}
            className="flex items-center gap-1 text-xs font-bold"
          >
            <style.Icon aria-hidden />
            {t.prankedTitle(lang)}
          </p>
          <p className="break-words text-sm font-bold [overflow-wrap:anywhere]">
            {prankText(event, lang)}
          </p>
          {points && (
            <p className="text-xs font-semibold text-icon-color/70">
              {t.prankedScore(lang)}:{" "}
              <b className="tabular-nums text-icon-color">{formatPoints(shown)}</b>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onDone}
          className="flex h-11 min-w-[2.75rem] shrink-0 items-center justify-center rounded-xl px-2 text-sm font-bold text-white"
          style={{ backgroundColor: style.color }}
        >
          {t.prankedDismiss(lang)}
        </button>
      </div>
    </div>
  );
}
