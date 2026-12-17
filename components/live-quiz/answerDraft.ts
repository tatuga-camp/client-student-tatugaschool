// Pure helpers for the phone's playing screens: what the player has picked
// or typed for the current question, and how a result reads. No service or
// React imports, so tests and any screen can load it.
import type {
  LiveAnswer,
  LiveAnswerAck,
  LiveFinal,
  LiveLast,
  LiveQuestion,
  LiveYou,
} from "../../interfaces/LiveQuiz";

/** A tap on choice `index`: SINGLE replaces the pick, MULTIPLE toggles it. */
export function toggleChoice(
  type: "SINGLE" | "MULTIPLE",
  picked: number[],
  index: number,
): number[] {
  if (type === "SINGLE") return [index];
  if (picked.includes(index)) return picked.filter((i) => i !== index);
  return [...picked, index].sort((a, b) => a - b);
}

/**
 * Whether the draft can go to the server. SINGLE: one pick; MULTIPLE: at
 * least one; FILL_BLANK: every box non-empty after trim (no blanks: no box,
 * always ready, as the server takes `blanks: []` then).
 */
export function readyToSend(
  q: LiveQuestion,
  picked: number[],
  blanks: string[],
): boolean {
  if (q.type === "FILL_BLANK") {
    if (blanks.length < q.blankCount) return false;
    return blanks.slice(0, q.blankCount).every((b) => b.trim() !== "");
  }
  const inRange = picked.every(
    (i) => Number.isInteger(i) && i >= 0 && i < q.choices.length,
  );
  if (!inRange) return false;
  return q.type === "SINGLE" ? picked.length === 1 : picked.length >= 1;
}

/** The wire answer for a draft that is ready to send. */
export function answerFor(
  q: LiveQuestion,
  picked: number[],
  blanks: string[],
): LiveAnswer {
  if (q.type === "FILL_BLANK") {
    return {
      question: q.index,
      blanks: blanks.slice(0, q.blankCount).map((b) => b.trim()),
    };
  }
  return { question: q.index, choices: [...picked] };
}

/**
 * How a settled answer reads on the phone. `stillOpen`: the same question is
 * still open now. A `phase` ack then means the acknowledgement never came
 * (timed out), not that time ran out, so the answer can be sent again. A
 * `busy` ack (the server's rate limit or a short hiccup) is never a time-up:
 * while the question is open it can be sent again too.
 */
export function ackOutcome(
  ack: LiveAnswerAck,
  stillOpen: boolean,
): "sent" | "failed" | "late" {
  if (ack.ok || ack.reason === "duplicate") return "sent";
  if (ack.reason === "shape") return "failed";
  if ((ack.reason === "phase" || ack.reason === "busy") && stillOpen) return "failed";
  return "late";
}

export type ResultTone ="right" | "partial" | "wrong" | "none";

/** How the last answer went; `none` when the player did not answer. */
export function resultTone(last: LiveLast | null): ResultTone {
  if (!last) return "none";
  if (last.fraction >= 1) return "right";
  if (last.fraction > 0) return "partial";
  return "wrong";
}

/** A, B, … Z, AA, AB … (a quiz may have more than 26 choices). */
export function choiceLetter(index: number): string {
  let n = index;
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

// Theme tokens error-color, primary-color, a darker warning-color (white text
// reads on it), success-color. Inline because choices cycle past four.
const CHOICE_COLORS = ["#F04438", "#2C7CD1", "#E0A800", "#27AE60"];

export function choiceColor(index: number): string {
  return CHOICE_COLORS[index % CHOICE_COLORS.length];
}

/**
 * Whole seconds until a server-time deadline, rounded up, never below 0.
 * `offset` is server time minus phone time. Null when there is no deadline.
 */
export function secondsLeft(
  deadlineAt: number | null,
  now: number,
  offset: number,
): number | null {
  if (deadlineAt === null) return null;
  return Math.max(0, Math.ceil((deadlineAt - offset - now) / 1000));
}

/** The server still takes an answer this long after the deadline. */
export const LATE_GRACE_MS = 500;

/**
 * The running question's time is up on this phone (deadline plus the
 * server's grace), whether or not a `closed` state has arrived: with the
 * teacher's screen offline none comes, yet the question still ends.
 */
export function timeRanOut(
  deadlineAt: number | null,
  now: number,
  offset: number,
): boolean {
  if (deadlineAt === null) return false;
  return now >= deadlineAt - offset + LATE_GRACE_MS;
}

/**
 * The game ended before it really started (in the lobby, or before any
 * result came in): there is no place or score worth showing, only "over".
 */
export function gameNeverPlayed(
  questionIndex: number,
  you: LiveYou,
  final: LiveFinal | null,
): boolean {
  if (questionIndex < 0) return true;
  if (you.last !== null) return false;
  const scores = final ? final.standings.map((s) => s.gameScore) : [you.gameScore];
  return scores.every((score) => score === 0);
}
