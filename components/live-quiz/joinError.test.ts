import test from "node:test";
import assert from "node:assert/strict";
import { joinErrorMessage, liveErrorCode } from "./joinError";
import { quizLiveLanguage as t } from "../../data/languages/quiz-live";

const nest = (message: unknown, statusCode = 400) => ({
  message,
  error: "Bad Request",
  statusCode,
});

test("liveErrorCode reads the code from a Nest error body", () => {
  assert.equal(liveErrorCode(nest("LIVE_NICKNAME")), "LIVE_NICKNAME");
  assert.equal(liveErrorCode(nest(["LIVE_FULL"], 409)), "LIVE_FULL");
  assert.equal(liveErrorCode(nest("browserToken is required")), null);
  assert.equal(liveErrorCode(undefined), null);
  assert.equal(liveErrorCode(null), null);
});

test("a refused join shows a translated sentence, never the raw code", () => {
  for (const lang of ["en", "th"] as const) {
    const cases: [unknown, string][] = [
      [nest("LIVE_NICKNAME"), t.nicknameNeedsLetter(lang)],
      [nest("LIVE_FULL", 409), t.gameFull(lang)],
      [nest("LIVE_KICKED", 403), t.kicked(lang)],
      [nest("LIVE_NOT_FOUND", 404), t.closed(lang)],
      [nest("LIVE_NOT_ENROLLED", 403), t.notEnrolled(lang)],
      [nest("LIVE_SOMETHING_NEW"), t.joinFailed(lang)],
      [nest("browserToken is required"), t.joinFailed(lang)],
      [undefined, t.joinFailed(lang)],
    ];
    for (const [error, expected] of cases) {
      const shown = joinErrorMessage(error, lang);
      assert.equal(shown, expected);
      assert.doesNotMatch(shown, /LIVE_/);
    }
  }
});
