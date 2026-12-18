// Pure helpers for being pranked: the meme round, the note's wording and the
// question label of a repeating game. No React imports.
import type { Language } from "../../interfaces";
import type { LiveItemEvent, LiveState, LiveYou } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { formatPoints } from "./playItem";

/** How many silly faces memeFaces.tsx draws. */
export const FACE_COUNT = 6;

/** A game whose questions repeat until a target (spec 4). */
export function repeatsGame(state: LiveState): boolean {
  const end = state.settings.end;
  return end === "TIME" || end === "POINTS";
}

/**
 * The question on screen is the pranked one: the prank is for this round and
 * the question has choice buttons (a fill-in is never a meme round).
 */
export function isMemeRound(you: LiveYou | null, state: LiveState): boolean {
  const prank = you?.prank;
  if (!prank || prank.kind !== "meme") return false;
  if (prank.questionIndex !== state.questionIndex) return false;
  if (!state.question) return false;
  return state.question.type !== "FILL_BLANK";
}

/** What was done to this player, naming who did it. */
export function prankText(event: LiveItemEvent, lang: Language): string {
  const th = lang === "th";
  const name = event.by.name;
  switch (event.kind) {
    case "steal":
      if (event.amount <= 0) {
        return th
          ? `${name} พยายามขโมยคะแนนจากคุณ แต่คุณไม่มีคะแนนให้ขโมย`
          : `${name} tried to steal from you, but you had nothing to take`;
      }
      return th
        ? `${name} ขโมย ${formatPoints(event.amount)} คะแนนจากคุณ`
        : `${name} stole ${formatPoints(event.amount)} points from you`;
    case "swap":
      return th
        ? `${name} สลับคะแนนกับคุณ`
        : `${name} swapped points with you`;
    case "meme":
      return th
        ? `${name} ส่งคำตอบมีมให้คุณ`
        : `${name} sent you meme answers`;
  }
}

/**
 * Which silly face a choice button wears: steady within a round, different
 * for every button (up to six) and from round to round.
 */
export function memeFaceIndex(round: number, choice: number): number {
  const n = FACE_COUNT;
  return ((((round * 2 + choice) % n) + n) % n);
}

/**
 * The question counter. A normal game shows "4 / 5" (or "Question 4 of 5"
 * when `long`); a repeating game has no total, so "Question 4".
 */
export function questionLabel(state: LiveState, lang: Language, long = false): string {
  const n = state.questionIndex + 1;
  if (repeatsGame(state)) return t.questionNumber(lang, n);
  return long
    ? t.questionOf(lang, n, state.questionCount)
    : t.questionShort(lang, n, state.questionCount);
}

/** The score shown `progress` (0 to 1) of the way from `before` to `after`. */
export function countedScore(before: number, after: number, progress: number): number {
  if (progress <= 0) return before;
  if (progress >= 1) return after;
  return Math.round(before + (after - before) * progress);
}

/** Whether the note shows numbers: a meme changes no points. */
export function notePoints(event: LiveItemEvent): boolean {
  return event.kind !== "meme";
}
