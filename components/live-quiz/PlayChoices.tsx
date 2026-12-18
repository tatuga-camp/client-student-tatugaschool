import { LuCheck } from "react-icons/lu";
import type { Language } from "../../interfaces";
import type { LiveQuestion } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { choiceColor, choiceLetter } from "./answerDraft";
import { MemeFace } from "./memeFaces";
import { memeFaceIndex } from "./playPrank";

type Props = {
  question: LiveQuestion;
  picked: number[];
  onTap: (index: number) => void;
  /** Sending, or sent: taps do nothing. */
  locked: boolean;
  /** The question is off on phones (settings.questionOnPhones false). */
  lettersOnly: boolean;
  /**
   * A meme prank: each button shows a silly face instead of its text and
   * picture. The letter and colour stay.
   */
  meme?: boolean;
  /** The round, so the faces differ from round to round. */
  round?: number;
  lang: Language;
};

/**
 * The choice buttons. With the question on the phone each button carries its
 * text (and picture); with it off (`lettersOnly`) they are big letters, a
 * 2 × 2 grid for four choices and a scrolling two-column grid for more.
 * The colours and letters match the teacher's screen.
 */
export function PlayChoices({
  question,
  picked,
  onTap,
  locked,
  lettersOnly,
  meme = false,
  round = 0,
  lang,
}: Props) {
  const multiple = question.type === "MULTIPLE";
  const few = question.choices.length <= 4;

  const button = (index: number) => {
    const choice = question.choices[index];
    const letter = choiceLetter(index);
    const on = picked.includes(index);
    // SINGLE: the tapped choice presses down and the others fade.
    const faded = !multiple && picked.length > 0 && !on;
    // A meme round hides the text: the label is the letter only.
    const label = choice.text && !meme
      ? `${t.choiceLabel(lang, letter)}: ${choice.text}`
      : t.choiceLabel(lang, letter);
    return (
      <button
        key={index}
        type="button"
        aria-label={label}
        aria-pressed={on}
        aria-disabled={locked || undefined}
        onClick={() => {
          if (!locked) onTap(index);
        }}
        style={{
          backgroundColor: choiceColor(index),
          animationDelay: `${index * 70}ms`,
        }}
        className={`lq-pop relative flex min-w-0 touch-manipulation select-none items-center gap-2.5 rounded-2xl border-b-4 border-black/20 text-left font-bold text-white transition [-webkit-tap-highlight-color:transparent] ${
          on ? "translate-y-0.5 border-b-[1px] ring-4 ring-white" : ""
        } ${faded ? "opacity-40" : ""} ${
          lettersOnly
            ? `justify-center text-4xl ${few ? "min-h-[96px]" : "min-h-[88px]"}`
            : "min-h-[56px] px-3 py-2.5 text-base"
        }`}
      >
        {lettersOnly ? (
          letter
        ) : (
          <>
            <span className="flex h-8 min-w-[2rem] shrink-0 items-center justify-center rounded-lg bg-white/25 px-1 text-sm">
              {letter}
            </span>
            {meme ? (
              <span className="flex min-w-0 flex-1 items-center justify-center">
                <MemeFace index={memeFaceIndex(round, index)} size={40} />
              </span>
            ) : (
              <>
            {choice.imageUrl && (
              <img
                src={choice.imageUrl}
                alt=""
                className="h-12 w-12 shrink-0 rounded-lg bg-white object-contain"
              />
            )}
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {choice.text}
            </span>
              </>
            )}
          </>
        )}
        {multiple && (
          <span
            aria-hidden
            className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white ${
              on ? "bg-white text-icon-color" : "bg-transparent"
            }`}
          >
            {on && <LuCheck className="text-sm" />}
          </span>
        )}
      </button>
    );
  };

  const indexes = question.choices.map((_, i) => i);
  if (lettersOnly) {
    return (
      <div
        className={`grid grid-cols-2 gap-3 ${few ? "flex-1 auto-rows-fr" : ""}`}
      >
        {indexes.map(button)}
      </div>
    );
  }
  return <div className="flex flex-col gap-2.5">{indexes.map(button)}</div>;
}
