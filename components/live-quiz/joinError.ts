// What a refused join shows. No service imports here (see the import-order
// note in pages/live/[key].tsx).
import type { Language } from "../../interfaces";
import { quizLiveLanguage as t } from "../../data/languages/quiz-live";

/** The server's reason code in a refused call's body, if it carries one. */
export function liveErrorCode(error: unknown): string | null {
  const message = (error as { message?: unknown } | null)?.message;
  const first = Array.isArray(message) ? message[0] : message;
  return typeof first === "string" && /^LIVE_[A-Z_]+$/.test(first)
    ? first
    : null;
}

/**
 * A sentence for a refused join. The server sends codes (LIVE_NICKNAME, ...),
 * never words for people, so anything unknown gets the generic line.
 */
export function joinErrorMessage(error: unknown, lang: Language): string {
  switch (liveErrorCode(error)) {
    case "LIVE_NICKNAME":
      return t.nicknameNeedsLetter(lang);
    case "LIVE_FULL":
      return t.gameFull(lang);
    case "LIVE_KICKED":
      return t.kicked(lang);
    case "LIVE_NOT_FOUND":
      // The info call found it a moment ago: it has ended since.
      return t.closed(lang);
    case "LIVE_NOT_ENROLLED":
      return t.notEnrolled(lang);
    default:
      return t.joinFailed(lang);
  }
}
