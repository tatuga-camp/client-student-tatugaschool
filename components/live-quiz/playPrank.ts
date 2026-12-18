// Pure helpers for being pranked: the meme faces and the note's wording.
// No React imports.
import type { Language } from "../../interfaces";
import type { LiveItemEvent, LivePlayTurn } from "../../interfaces/LiveQuiz";
import { formatPoints } from "./playItem";

/** How many silly faces memeFaces.tsx draws. */
export const FACE_COUNT = 6;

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
 * Who sent meme answers for this turn, or null. The server never attaches a
 * meme to a FILL_BLANK question; one that leaks in is ignored (no faces to
 * draw on typed answers).
 */
export function memeByFor(turn: LivePlayTurn | null): string | null {
  if (!turn?.meme || turn.question.type === "FILL_BLANK") return null;
  return turn.meme.byName;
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
