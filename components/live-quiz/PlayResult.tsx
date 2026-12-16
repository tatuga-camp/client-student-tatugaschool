import type { Language } from "../../interfaces";
import type { LiveReveal, LiveState, LiveYou } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { choiceColor, choiceLetter, resultTone, type ResultTone } from "./answerDraft";
import { LiveAvatar } from "./LiveAvatar";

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
  lang,
}: {
  state: LiveState;
  you: LiveYou;
  reveal: LiveReveal | null;
  lang: Language;
}) {
  // `last` may still describe an earlier question (no answer to this one).
  const last =
    you.last && you.last.questionIndex === state.questionIndex ? you.last : null;
  const tone = resultTone(last);
  const mood = tone === "right" || tone === "partial" ? "happy" : tone === "wrong" ? "sad" : undefined;
  const thisReveal =
    reveal && reveal.questionIndex === state.questionIndex ? reveal : null;
  const gap =
    you.gapToNext !== null && you.nextName
      ? you.place <= 1
        ? t.aheadOf(lang, you.gapToNext, you.nextName)
        : t.behind(lang, you.gapToNext, you.nextName)
      : null;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_TAG[tone]}`}>
        {toneLabel(tone, lang)}
      </span>
      <LiveAvatar
        photo={you.photo}
        name={you.name}
        id={you.playerId}
        size={96}
        mood={mood}
      />
      <b className={`text-3xl tabular-nums ${TONE_POINTS[tone]}`}>
        {t.pointsWon(lang, last?.gamePoints ?? 0)}
      </b>
      {last && last.speedPoints > 0 && (
        <span className="text-xs text-icon-color/70">
          {t.pointsSplit(lang, last.basePoints, last.speedPoints)}
        </span>
      )}
      {thisReveal && <TheAnswer reveal={thisReveal} state={state} lang={lang} />}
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
