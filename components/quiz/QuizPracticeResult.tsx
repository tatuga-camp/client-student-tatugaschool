import React from "react";
import { MdCheck, MdClose } from "react-icons/md";
import { quizLanguage } from "../../data/languages";
import { Language, StudentQuizQuestion, StudentQuizView } from "../../interfaces";
import { promptSegments } from "../../utils/quizTake";

type Props = {
  view: StudentQuizView;
  language: Language;
  busy: boolean;
  onRetry: () => void;
  onHandIn: () => void;
};

function promptText(question: StudentQuizQuestion): string {
  if (question.type !== "FILL_BLANK") return question.prompt;
  return promptSegments(question.prompt)
    .map((s) => (s.kind === "text" ? s.text : "____"))
    .join("");
}

/** What the student answered, as text ("" when they left it empty). */
function givenText(question: StudentQuizQuestion, view: StudentQuizView): string {
  const mine = view.answers.find((a) => a.questionId === question.id);
  if (!mine) return "";
  if (question.type === "FILL_BLANK")
    return question.blanks
      .map((b) => mine.blankAnswers.find((a) => a.blankId === b.id)?.value.trim())
      .filter(Boolean)
      .join(" · ");
  return question.options
    .map((o, i) =>
      mine.selectedOptionIds.includes(o.id) ? o.text || `${i + 1}` : "",
    )
    .filter(Boolean)
    .join(" · ");
}

/**
 * Self-study, after "Check my answers": the score against the pass mark and
 * which questions to look at again, never the right answers. "Hand in" shows
 * only once the best try reaches the mark.
 */
export default function QuizPracticeResult({
  view,
  language,
  busy,
  onRetry,
  onHandIn,
}: Props) {
  const practice = view.practice;
  const checked = practice?.checked;
  if (!practice || !checked) return null;
  const { passPercent, passed, bestPercent, tryCount } = practice;
  const thisPassed = checked.percent >= passPercent;
  const byId = new Map(view.questions.map((q) => [q.id, q]));
  const wrong = checked.items
    .map((item, i) => ({ ...item, number: i + 1, question: byId.get(item.questionId) }))
    .filter((item) => !item.correct && item.question);
  const perfect = bestPercent === 100;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col font-Anuphan text-icon-color">
      <main className="flex flex-1 flex-col gap-4 p-5">
        <section className="rounded-3xl border border-gray-100 bg-white p-6 text-center">
          <span
            role="status"
            className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${
              thisPassed
                ? "bg-success-color/10 text-success-color"
                : "bg-warning-color/20"
            }`}
          >
            {thisPassed
              ? quizLanguage.practicePassed(language)
              : quizLanguage.practiceNotYet(language)}
          </span>
          <p
            className={`mt-3 text-5xl font-bold tabular-nums ${thisPassed ? "text-success-color" : ""}`}
          >
            {checked.percent}%
          </p>
          <div className="relative mb-3 mt-9 h-3.5 rounded-full bg-gray-100">
            <div
              className={`h-full rounded-full ${thisPassed ? "bg-success-color" : "bg-warning-color"}`}
              style={{ width: `${checked.percent}%` }}
            />
            <span
              aria-hidden
              className="absolute -bottom-1 -top-1 w-[3px] rounded bg-icon-color"
              style={{ left: `calc(${passPercent}% - 3px)` }}
            />
            <span
              className="absolute -top-6 whitespace-nowrap text-xs font-semibold"
              // Kept inside the card for a mark near either end.
              style={{
                left: `${Math.min(84, Math.max(16, passPercent))}%`,
                transform: "translateX(-50%)",
              }}
            >
              {quizLanguage.toPass(language, passPercent)}
            </span>
          </div>
          <p className="text-sm text-icon-color/70">
            {quizLanguage.rightCount(
              language,
              checked.correctCount,
              checked.items.length,
            )}
          </p>
          <p className="mt-1 text-sm text-icon-color/70">
            {quizLanguage.tryAndBest(language, tryCount, bestPercent ?? 0)}
          </p>
        </section>

        <section className="rounded-3xl border border-gray-100 bg-white p-5">
          <h2 className="font-semibold">
            {wrong.length > 0
              ? quizLanguage.lookAgain(language)
              : quizLanguage.allRight(language)}
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {checked.items.map((item, i) => (
              <li
                key={item.questionId}
                className={`flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-white ${
                  item.correct ? "bg-success-color" : "bg-error-color"
                }`}
              >
                {i + 1}
                {item.correct ? (
                  <MdCheck aria-label={quizLanguage.right(language)} />
                ) : (
                  <MdClose aria-label={quizLanguage.notRight(language)} />
                )}
              </li>
            ))}
          </ul>
          {wrong.length > 0 && (
            <ul className="mt-4 flex flex-col divide-y divide-gray-100">
              {wrong.map(({ questionId, number, question }) => (
                <li key={questionId} className="py-3 text-sm first:pt-0 last:pb-0">
                  <p className="line-clamp-3 whitespace-pre-line break-words font-medium">
                    {number}. {promptText(question!)}
                  </p>
                  <p className="mt-1 break-words text-icon-color/60">
                    {quizLanguage.yourAnswer(language)}:{" "}
                    {givenText(question!, view) || quizLanguage.noAnswer(language)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <footer className="sticky bottom-0 flex flex-col gap-3 border-t border-gray-100 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {passed && (
          <button
            type="button"
            disabled={busy}
            onClick={onHandIn}
            className="w-full rounded-2xl bg-primary-color py-3 font-semibold text-white disabled:opacity-50"
          >
            {quizLanguage.handInBest(language, bestPercent ?? 0)}
          </button>
        )}
        {!perfect && (
          <button
            type="button"
            disabled={busy}
            onClick={onRetry}
            className={`w-full rounded-2xl py-3 font-semibold disabled:opacity-50 ${
              passed
                ? "border border-gray-200 text-icon-color"
                : "bg-primary-color text-white"
            }`}
          >
            {passed
              ? quizLanguage.tryForMore(language)
              : quizLanguage.retry(language)}
          </button>
        )}
      </footer>
    </div>
  );
}
