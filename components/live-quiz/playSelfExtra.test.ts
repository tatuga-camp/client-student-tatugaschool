// C5 extra checks: the header's urgency and clock offset, and a time-out
// that is not taken keeps the same turn so it can be sent again.
import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LiveSettings, LiveYou, LivePlayTurn, LivePlayResult } from "../../interfaces/LiveQuiz";
import { PlaySelfHeader } from "./PlaySelfHeader";
import { INITIAL_PLAY_LOOP, msLeft, playLoop } from "./playLoop";
import { shouldSendTimeUp, timeLeftMs, playResultTone } from "./playSelfView";

const settings: LiveSettings = {
  access: "SUBJECT", questionOnPhones: true, speedBonus: true, sound: true,
  secondsPerQuestion: 20, style: "PLAY", end: "TIME", endMinutes: 10, endPoints: null,
};
const you = { playerId: "p", name: "N", photo: "", gameScore: 0, place: 1, gapToNext: null, nextName: null, last: null, answeredCurrent: false } as unknown as LiveYou;
const head = (endsAt: number, offset = 0) =>
  renderToStaticMarkup(h(PlaySelfHeader, { settings, endsAt, offset, you, timeUp: async () => false, lang: "en" }));

test("header: pulses in the last 10 s, not before; shows 00:00 once past", () => {
  assert.match(head(Date.now() + 8_000), /lq-pulse/);
  assert.doesNotMatch(head(Date.now() + 60_000), /lq-pulse/);
  const past = head(Date.now() - 5_000);
  assert.match(past, /00:00/);
  assert.match(past, /lq-pulse/);
});

test("header: the countdown follows the server clock offset, not the phone's", () => {
  // Phone clock 1 h behind the server: server time = phone + 3 600 000.
  const html = head(Date.now() + 3_600_000 + 120_000, 3_600_000);
  assert.match(html, /0[12]:[0-5]\d/);
  assert.equal(timeLeftMs(1_000_000, 400_000, 500_000), 100_000);
});

test("time-up is re-sent every 2 s and never before 0", () => {
  assert.equal(shouldSendTimeUp(1, null, 0), false);
  assert.equal(shouldSendTimeUp(0, null, 0), true);
  assert.equal(shouldSendTimeUp(0, 0, 1999), false);
  assert.equal(shouldSendTimeUp(0, 0, 2000), true);
});

test("a time-out that was not taken keeps the turn, and a later answer still lands", () => {
  const turn = { round: 3, openedAt: 0, deadlineAt: 1000, serverNow: 0, meme: null,
    question: { index: 0, type: "SINGLE", prompt: "q", attachment: null, choices: [], blankCount: 0, buttonsOk: true } } as unknown as LivePlayTurn;
  let s = playLoop(INITIAL_PLAY_LOOP, { type: "opened", turn });
  s = playLoop(s, { type: "sent" });
  s = playLoop(s, { type: "refused", reason: "busy" });
  assert.equal(s.step, "question");
  assert.equal(s.turn, turn);
  assert.equal(msLeft(turn, 5000, 0), 0);
  s = playLoop(s, { type: "sent" });
  const r = { round: 3, correct: false, fraction: 0, gamePoints: 0, basePoints: 0, speedPoints: 0, correctChoices: [0], acceptedAnswers: [], itemWon: false } as LivePlayResult;
  s = playLoop(s, { type: "answered", result: r });
  assert.equal(s.step, "result");
  assert.equal(playResultTone(r, true), "none");
});
