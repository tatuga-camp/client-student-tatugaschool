import { LuGift } from "react-icons/lu";
import type { Language } from "../../interfaces";
import type { LivePlayResult, LiveQuestion, LiveYou } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { choiceColor, choiceLetter } from "./answerDraft";
import { LiveAvatar } from "./LiveAvatar";
import { avatarMotion, Confetti, TONE_POINTS, TONE_TAG, toneLabel } from "./PlayResult";
import { playResultTone } from "./playSelfView";

/** The right answer of this turn, from the answer's own result. */
function TheAnswer({
  result,
  question,
  lang,
}: {
  result: LivePlayResult;
  question: LiveQuestion;
  lang: Language;
}) {
  const typed = result.acceptedAnswers.map((accepted) => accepted[0]).filter(Boolean);
  if (result.correctChoices.length === 0 && typed.length === 0) return null;
  return (
    <div className="flex max-w-full flex-col items-center gap-1.5">
      <span className="text-xs font-semibold text-icon-color/70">{t.theAnswer(lang)}</span>
      {question.type === "FILL_BLANK" || result.correctChoices.length === 0 ? (
        <p className="max-w-full break-words rounded-xl bg-success-color/10 px-3 py-1.5 text-sm font-bold text-success-color [overflow-wrap:anywhere]">
          {typed.join(" · ")}
        </p>
      ) : (
        <div className="flex flex-wrap justify-center gap-1.5">
          {result.correctChoices.map((i) => (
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
 * One Play answer's result on the phone: right or wrong, the points won, the
 * right answer, own place and points, the item card while an item is held,
 * and "Next question" (the loop also moves on by itself).
 */
export function PlaySelfResult({
  result,
  timedOut,
  question,
  you,
  onOpenItem,
  onNext,
  lang,
}: {
  result: LivePlayResult;
  /** The phone's clock ran out and it sent a time-out. */
  timedOut: boolean;
  question: LiveQuestion;
  you: LiveYou;
  onOpenItem: () => void;
  onNext: () => void;
  lang: Language;
}) {
  const tone = playResultTone(result, timedOut);
  const mood = tone === "right" || tone === "partial" ? "happy" : tone === "wrong" ? "sad" : undefined;
  const celebrate = tone === "right" || tone === "partial";
  return (
    <div className="lq-rise relative mx-4 mb-4 flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl bg-white px-4 py-5 text-center text-icon-color">
      {celebrate && <Confetti />}
      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_TAG[tone]}`}>
        {toneLabel(tone, lang)}
      </span>
      <div className={avatarMotion(you.photo, tone)}>
        <LiveAvatar photo={you.photo} name={you.name} id={you.playerId} size={80} mood={mood} />
      </div>
      <b className={`text-3xl tabular-nums ${TONE_POINTS[tone]}`}>
        {t.pointsWon(lang, result.gamePoints)}
      </b>
      {result.speedPoints > 0 && (
        <span className="text-xs text-icon-color/70">
          {t.pointsSplit(lang, result.basePoints, result.speedPoints)}
        </span>
      )}
      <TheAnswer result={result} question={question} lang={lang} />
      {you.item === true && (
        <button
          type="button"
          onClick={onOpenItem}
          className="lq-pop flex min-h-[44px] w-full max-w-xs items-center gap-3 rounded-2xl border-2 border-primary-color bg-primary-color/10 px-4 py-2 text-left"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-color text-xl text-white">
            <LuGift aria-hidden />
          </span>
          <span className="min-w-0">
            <b className="block text-sm">
              {result.itemWon ? t.itemWon(lang) : t.itemHeld(lang)}
            </b>
            <span className="block text-xs text-icon-color/70">{t.itemWonHint(lang)}</span>
          </span>
        </button>
      )}
      <div className="chunky w-full max-w-xs px-4 py-3">
        <b className="block text-base">{t.youArePlace(lang, you.place)}</b>
        <span className="block text-xs text-icon-color/70">{t.points(lang, you.gameScore)}</span>
      </div>
      <button type="button" onClick={onNext} className="chunky-btn h-12 w-full max-w-xs shrink-0 text-base">
        {t.nextQuestion(lang)}
      </button>
    </div>
  );
}
