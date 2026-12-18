import { useEffect, useRef } from "react";
import type { Language } from "../../interfaces";
import type { LiveSettings, LiveYou } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { formatPoints } from "./playItem";
import { shouldSendTimeUp, targetLabel, timeLeftMs } from "./playSelfView";
import { useNow } from "./useNow";

/** The last seconds of a TIME game pulse. */
const URGENT_MS = 10_000;

function Cell({ caption, value, urgent = false }: { caption: string; value: string; urgent?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center rounded-xl border border-white/25 bg-white/15 px-2 py-1">
      <span className="truncate text-[11px] font-semibold text-white/80">{caption}</span>
      <b
        className={`truncate text-base tabular-nums ${urgent ? "lq-pulse text-warning-color" : "text-white"}`}
      >
        {value}
      </b>
    </div>
  );
}

/**
 * The bar over the Play loop: own points, own place and the game's target
 * (the time left, or the points to reach). When this phone's clock reaches
 * `endsAt` it sends `play:time`, then again every 2 s until the phase
 * changes (this bar is gone then).
 */
export function PlaySelfHeader({
  settings,
  endsAt,
  offset,
  you,
  timeUp,
  lang,
}: {
  settings: LiveSettings;
  endsAt: number | null | undefined;
  offset: number;
  you: LiveYou;
  timeUp: () => Promise<boolean>;
  lang: Language;
}) {
  const timed = settings.end === "TIME" && typeof endsAt === "number";
  const now = useNow(timed, 500);
  const left = timed ? timeLeftMs(endsAt, now, offset) : null;
  const target = targetLabel(settings, endsAt, now, offset);

  const lastSent = useRef<number | null>(null);
  useEffect(() => {
    if (!shouldSendTimeUp(left, lastSent.current, now)) return;
    lastSent.current = now;
    void timeUp();
  }, [left, now, timeUp]);

  return (
    <div className="flex gap-2 px-4 pb-2 pt-1">
      <Cell caption={t.playPointsCaption(lang)} value={formatPoints(you.gameScore)} />
      <Cell caption={t.playPlaceCaption(lang)} value={t.playPlace(lang, you.place)} />
      {target !== null && (
        <Cell
          caption={settings.end === "TIME" ? t.playTimeCaption(lang) : t.playTargetCaption(lang)}
          value={target}
          urgent={left !== null && left <= URGENT_MS}
        />
      )}
    </div>
  );
}
