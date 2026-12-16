import { LuCheck, LuSend, LuTimer } from "react-icons/lu";
import type { Language } from "../../interfaces";
import type { LiveQuestion } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { choiceColor, choiceLetter } from "./answerDraft";

type Props = {
  /** An answer reached the server for this question. */
  sent: boolean;
  /** Not sent yet, but on its way: its acknowledgement has not come back. */
  sending?: boolean;
  /** Still `open`: the others are answering. */
  open: boolean;
  question: LiveQuestion | null;
  /** What this phone sent, when it knows (not after a reload). */
  picked: number[];
  blanks: string[];
  lang: Language;
};

/**
 * After answering ("Answer sent"), while the answer is still on its way after
 * the close ("Sending…"), or when time ran out first ("Time's up").
 */
export function PlaySent({ sent, sending = false, open, question, picked, blanks, lang }: Props) {
  const waiting = !sent && sending;
  const typed = blanks.map((b) => b.trim()).filter((b) => b !== "");
  const showPicks = sent && question !== null && question.type !== "FILL_BLANK" && picked.length > 0;
  const showTyped = sent && question?.type === "FILL_BLANK" && typed.length > 0;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center text-white">
      <span
        className={`${sent ? "lq-pop" : waiting ? "" : "lq-shake"} flex h-20 w-20 items-center justify-center rounded-full bg-white/20 text-4xl`}
      >
        {sent ? <LuCheck aria-hidden /> : waiting ? <LuSend aria-hidden /> : <LuTimer aria-hidden />}
      </span>
      <b role={waiting ? "status" : undefined} className="text-2xl">
        {sent ? t.answerSent(lang) : waiting ? t.sending(lang) : t.timesUp(lang)}
      </b>
      {(showPicks || showTyped) && (
        <div className="flex max-w-full flex-col items-center gap-1.5">
          <span className="text-xs font-semibold text-white/80">{t.yourAnswer(lang)}</span>
          {showPicks && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {picked.map((i) => (
                <span
                  key={i}
                  style={{ backgroundColor: choiceColor(i) }}
                  className="flex h-10 min-w-[2.5rem] items-center justify-center rounded-xl border-b-4 border-black/20 px-2 text-lg font-bold"
                >
                  {choiceLetter(i)}
                </span>
              ))}
            </div>
          )}
          {showTyped && (
            <p className="max-w-full break-words rounded-xl bg-white/15 px-3 py-1.5 text-sm font-semibold [overflow-wrap:anywhere]">
              {typed.join(" · ")}
            </p>
          )}
        </div>
      )}
      {!waiting && (!sent || open) && (
        <p className="max-w-xs text-sm text-white/85">
          {sent ? t.waitForOthers(lang) : t.noAnswerSent(lang)}
        </p>
      )}
    </div>
  );
}
