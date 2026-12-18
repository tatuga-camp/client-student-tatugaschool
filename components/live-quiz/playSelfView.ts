// Pure helpers for the phone's own Play loop screens (design 6): the
// header's target, the time-up re-sends, the answer to send and how a result
// reads. No React imports.
import type {
  LiveFinal,
  LivePlayAnswer,
  LivePlayResult,
  LivePlayTurn,
  LiveSettings,
  LiveYou,
} from "../../interfaces/LiveQuiz";
import type { ResultTone } from "./answerDraft";
import { formatPoints } from "./playItem";

/** `play:time` is sent again this often until the phase changes. */
export const TIME_UP_RESEND_MS = 2000;
/** A `play:next` or answer that was not taken (busy) is tried again after this. */
export const NEXT_RETRY_MS = 1500;

/** mm:ss, whole seconds rounded up, never below 00:00. */
export function clockLabel(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Time left to a server-time `endsAt` on this phone's clock (`offset` is
 * server time minus phone time). Null when the game has no time target.
 */
export function timeLeftMs(
  endsAt: number | null | undefined,
  nowMs: number,
  offset: number,
): number | null {
  if (endsAt === null || endsAt === undefined) return null;
  return Math.max(0, endsAt - offset - nowMs);
}

/** The header's target: "06:12" for a TIME game, "5,000" for a POINTS one. */
export function targetLabel(
  settings: LiveSettings,
  endsAt: number | null | undefined,
  nowMs: number,
  offset: number,
): string | null {
  if (settings.style !== "PLAY") return null;
  if (settings.end === "TIME") {
    const left = timeLeftMs(endsAt, nowMs, offset);
    return left === null ? null : clockLabel(left);
  }
  if (settings.end === "POINTS" && settings.endPoints) {
    return formatPoints(settings.endPoints);
  }
  return null;
}

/** Send `play:time` at 0, then again every TIME_UP_RESEND_MS. */
export function shouldSendTimeUp(
  msLeft: number | null,
  lastSentAt: number | null,
  nowMs: number,
): boolean {
  if (msLeft === null || msLeft > 0) return false;
  return lastSentAt === null || nowMs - lastSentAt >= TIME_UP_RESEND_MS;
}

/** The wire answer for the open turn (the draft is ready to send). */
export function playAnswerFor(
  turn: LivePlayTurn,
  picked: number[],
  blanks: string[],
): LivePlayAnswer {
  const q = turn.question;
  if (q.type === "FILL_BLANK") {
    return {
      round: turn.round,
      blanks: blanks.slice(0, q.blankCount).map((b) => b.trim()),
    };
  }
  return { round: turn.round, choices: [...picked] };
}

/**
 * The `you` to keep when the server pushes one. In a Play game a pushed `you`
 * (a place update, read on any server instance) can be older than the one
 * this phone just got with its own answer: one with a lower round is
 * dropped, so the item card and round do not step back.
 */
export function keepNewerYou(current: LiveYou | null, pushed: LiveYou): LiveYou {
  if (
    current &&
    current.playerId === pushed.playerId &&
    typeof current.round === "number" &&
    typeof pushed.round === "number" &&
    pushed.round < current.round
  ) {
    return current;
  }
  return pushed;
}

/** How a Play result reads; a time-out that scored nothing is no answer. */
export function playResultTone(
  result: LivePlayResult | null,
  timedOut: boolean,
): ResultTone {
  if (!result) return "none";
  if (result.fraction >= 1) return "right";
  if (result.fraction > 0) return "partial";
  return timedOut ? "none" : "wrong";
}

/**
 * A Play game ended before anyone played: no question finished by this
 * player and no points anywhere (the Classic check reads `questionIndex`,
 * which stays -1 in Play).
 */
export function playNeverPlayed(you: LiveYou, final: LiveFinal | null): boolean {
  if ((you.round ?? 0) > 0) return false;
  const scores = final ? final.standings.map((s) => s.gameScore) : [you.gameScore];
  return scores.every((score) => score === 0);
}
