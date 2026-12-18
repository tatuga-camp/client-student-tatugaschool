import { useEffect, useMemo, useRef } from "react";
import type { Language } from "../../interfaces";
import type { LiveReveal, LiveState, LiveYou } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { choiceColor, choiceLetter, resultTone, type ResultTone } from "./answerDraft";
import { LiveAvatar } from "./LiveAvatar";
import { mascotForPhoto } from "../../utils/mascot";
import type { PhoneSound } from "./sound/liveSfx";
import { LuGift } from "react-icons/lu";

const CONFETTI_COLORS = ["#FFCD1B", "#F04438", "#27AE60", "#FFFFFF", "#569DF8"];

/** A one-shot burst of paper bits over the result (hidden for reduced motion). */
function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.4,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      })),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {bits.map((b, i) => (
        <span
          key={i}
          className="lq-confetti"
          style={{ left: `${b.left}%`, animationDelay: `${b.delay}s`, background: b.color }}
        />
      ))}
    </div>
  );
}

const TONE_TAG: Record<ResultTone, string> = {
  right: "bg-success-color/15 text-success-color",
  partial: "bg-warning-color/25 text-icon-color",
  wrong: "bg-error-color/10 text-error-color",
  none: "bg-icon-color/10 text-icon-color/70",
};

const TONE_POINTS: Record<ResultTone, string> = {
  right: "text-success-color",
  partial: "text-primary-color",
  wrong: "text-icon-color/60",
  none: "text-icon-color/60",
};

function toneLabel(tone: ResultTone, lang: Language): string {
  switch (tone) {
    case "right":
      return t.correct(lang);
    case "partial":
      return t.partlyCorrect(lang);
    case "wrong":
      return t.wrong(lang);
    case "none":
      return t.noAnswer(lang);
  }
}

/**
 * The avatar's entrance: a mascot bounces in (or shakes on a wrong answer);
 * a photo student's picture, or a name initial, stays still.
 */
export function avatarMotion(photo: string, tone: ResultTone): string {
  if (mascotForPhoto(photo) === null) return "";
  return tone === "wrong" ? "lq-shake" : "lq-pop";
}

/** The right answer, when the reveal for this question has arrived. */
function TheAnswer({ reveal, state, lang }: { reveal: LiveReveal; state: LiveState; lang: Language }) {
  const q = state.question;
  const typed = reveal.acceptedAnswers.map((accepted) => accepted[0]).filter(Boolean);
  if (reveal.correctChoices.length === 0 && typed.length === 0) return null;
  return (
    <div className="flex max-w-full flex-col items-center gap-1.5">
      <span className="text-xs font-semibold text-icon-color/70">{t.theAnswer(lang)}</span>
      {q?.type === "FILL_BLANK" || reveal.correctChoices.length === 0 ? (
        <p className="max-w-full break-words rounded-xl bg-success-color/10 px-3 py-1.5 text-sm font-bold text-success-color [overflow-wrap:anywhere]">
          {typed.join(" · ")}
        </p>
      ) : (
        <div className="flex flex-wrap justify-center gap-1.5">
          {reveal.correctChoices.map((i) => (
            <span
              key={i}
              style={{ backgroundColor: choiceColor(i) }}
              className="flex h-9 min-w-[2.25rem] items-center justify-center rounded-xl border-b-4 border-black/20 px-2 font-bold text-white"
            >
              {choiceLetter(i)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * After a question (reveal, board): right or wrong, the points won, own
 * place and the gap to the next player.
 */
export function PlayResult({
  state,
  you,
  reveal,
  play,
  quiet = false,
  onOpenItem,
  lang,
}: {
  state: LiveState;
  you: LiveYou;
  reveal: LiveReveal | null;
  play: (s: PhoneSound) => void;
  /** This result was already shown before a reload: no sound again. */
  quiet?: boolean;
  /** Play style: opens the sheet for the item this player holds. */
  onOpenItem?: () => void;
  lang: Language;
}) {
  // `last` may still describe an earlier question (no answer to this one).
  const last =
    you.last && you.last.questionIndex === state.questionIndex ? you.last : null;
  // The server scores a player who did not answer with zeros: that is no
  // answer, not a wrong one.
  const tone =
    last && last.fraction === 0 && !you.answeredCurrent ? "none" : resultTone(last);
  const mood = tone === "right" || tone === "partial" ? "happy" : tone === "wrong" ? "sad" : undefined;
  // One sound per question, when its result shows (not on a re-render).
  const soundFor = useRef(-1);
  useEffect(() => {
    if (state.phase !== "reveal" || tone === "none" || quiet) return;
    if (soundFor.current === state.questionIndex) return;
    soundFor.current = state.questionIndex;
    play(tone === "wrong" ? "wrong" : "right");
  }, [state.phase, state.questionIndex, tone, play, quiet]);
  const celebrate = tone === "right" || tone === "partial";
  const thisReveal =
    reveal && reveal.questionIndex === state.questionIndex ? reveal : null;
  const gap =
    you.gapToNext !== null && you.nextName
      ? you.gapToNext === 0
        ? t.levelWith(lang, you.nextName)
        : you.place <= 1
        ? t.aheadOf(lang, you.gapToNext, you.nextName)
        : t.behind(lang, you.gapToNext, you.nextName)
      : null;

  return (
    <div className="lq-rise relative flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
      {celebrate && state.phase === "reveal" && <Confetti />}
      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_TAG[tone]}`}>
        {toneLabel(tone, lang)}
      </span>
      <div className={avatarMotion(you.photo, tone)}>
        <LiveAvatar
          photo={you.photo}
          name={you.name}
          id={you.playerId}
          size={96}
          mood={mood}
        />
      </div>
      <b className={`text-3xl tabular-nums ${TONE_POINTS[tone]}`}>
        {t.pointsWon(lang, last?.gamePoints ?? 0)}
      </b>
      {last && last.speedPoints > 0 && (
        <span className="text-xs text-icon-color/70">
          {t.pointsSplit(lang, last.basePoints, last.speedPoints)}
        </span>
      )}
      {thisReveal && <TheAnswer reveal={thisReveal} state={state} lang={lang} />}
      {you.item && onOpenItem && (
        <button
          type="button"
          onClick={onOpenItem}
          disabled={!you.item.usable}
          className="lq-pop flex min-h-[44px] w-full max-w-xs items-center gap-3 rounded-2xl border-2 border-primary-color bg-primary-color/10 px-4 py-2 text-left disabled:opacity-60"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-color text-xl text-white">
            <LuGift aria-hidden />
          </span>
          <span className="min-w-0">
            <b className="block text-sm">{t.itemWon(lang)}</b>
            <span className="block text-xs text-icon-color/70">{t.itemWonHint(lang)}</span>
          </span>
        </button>
      )}
      <div className="chunky w-full max-w-xs px-4 py-3">
        <b className="block text-base">{t.youArePlace(lang, you.place)}</b>
        <span className="block text-xs text-icon-color/70">
          {t.points(lang, you.gameScore)}
          {gap ? ` · ${gap}` : ""}
        </span>
      </div>
    </div>
  );
}
