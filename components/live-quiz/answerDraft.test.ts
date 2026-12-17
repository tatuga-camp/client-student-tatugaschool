import test from "node:test";
import assert from "node:assert/strict";
import type { LiveFinal, LiveLast, LiveQuestion, LiveYou } from "../../interfaces/LiveQuiz";
import {
  ackOutcome,
  answerFor,
  choiceColor,
  choiceLetter,
  gameNeverPlayed,
  readyToSend,
  resultTone,
  secondsLeft,
  timeRanOut,
  toggleChoice,
} from "./answerDraft";

const question = (
  type: LiveQuestion["type"],
  extra: Partial<LiveQuestion> = {},
): LiveQuestion => ({
  index: 3,
  type,
  prompt: "Which planet is closest to the Sun?",
  attachment: null,
  choices:
    type === "FILL_BLANK"
      ? []
      : [
          { text: "Venus", imageUrl: null },
          { text: "Mercury", imageUrl: null },
          { text: "Mars", imageUrl: null },
          { text: "Earth", imageUrl: null },
        ],
  blankCount: type === "FILL_BLANK" ? 2 : 0,
  buttonsOk: type !== "FILL_BLANK",
  ...extra,
});

const last = (fraction: number): LiveLast => ({
  questionIndex: 0,
  correct: fraction >= 1,
  fraction,
  gamePoints: Math.round(fraction * 1000),
  basePoints: Math.round(fraction * 1000),
  speedPoints: 0,
});

test("toggleChoice: SINGLE keeps only the newest pick", () => {
  assert.deepEqual(toggleChoice("SINGLE", [0], 2), [2]);
  assert.deepEqual(toggleChoice("SINGLE", [], 1), [1]);
  assert.deepEqual(toggleChoice("SINGLE", [2], 2), [2]);
});

test("toggleChoice: MULTIPLE adds and removes, kept in order", () => {
  assert.deepEqual(toggleChoice("MULTIPLE", [0], 2), [0, 2]);
  assert.deepEqual(toggleChoice("MULTIPLE", [0, 2], 0), [2]);
  assert.deepEqual(toggleChoice("MULTIPLE", [2], 0), [0, 2]);
  assert.deepEqual(toggleChoice("MULTIPLE", [1], 1), []);
});

test("readyToSend: SINGLE needs exactly one pick", () => {
  const q = question("SINGLE");
  assert.equal(readyToSend(q, [], []), false);
  assert.equal(readyToSend(q, [1], []), true);
  assert.equal(readyToSend(q, [1, 2], []), false);
});

test("readyToSend: MULTIPLE needs at least one pick", () => {
  const q = question("MULTIPLE");
  assert.equal(readyToSend(q, [], []), false);
  assert.equal(readyToSend(q, [3], []), true);
  assert.equal(readyToSend(q, [0, 3], []), true);
});

test("readyToSend: a pick outside the choices is never ready", () => {
  assert.equal(readyToSend(question("SINGLE"), [4], []), false);
  assert.equal(readyToSend(question("MULTIPLE"), [0, -1], []), false);
});

test("readyToSend: FILL_BLANK needs every box filled after trim", () => {
  const q = question("FILL_BLANK");
  assert.equal(readyToSend(q, [], ["Mercury", "Venus"]), true);
  assert.equal(readyToSend(q, [], ["Mercury", "   "]), false);
  assert.equal(readyToSend(q, [], ["Mercury"]), false);
  assert.equal(readyToSend(q, [], []), false);
});

test("readyToSend: FILL_BLANK with no blanks is ready, and sends no blanks", () => {
  // The server takes blanks: [] when the question has no blanks
  // (blankCount = blanks.length), and the phone draws no box for it.
  const q = question("FILL_BLANK", { blankCount: 0 });
  assert.equal(readyToSend(q, [], []), true);
  assert.equal(readyToSend(q, [], ["abc"]), true);
  assert.deepEqual(answerFor(q, [], ["abc"]), { question: 3, blanks: [] });
});

test("ackOutcome: ok and duplicate are sent; shape fails", () => {
  assert.equal(ackOutcome({ ok: true }, false), "sent");
  assert.equal(ackOutcome({ ok: false, reason: "duplicate" }, false), "sent");
  assert.equal(ackOutcome({ ok: false, reason: "shape" }, true), "failed");
  assert.equal(ackOutcome({ ok: false, reason: "shape" }, false), "failed");
});

test("ackOutcome: a phase ack while the question is still open can be sent again", () => {
  // A timed-out ack settles as phase; the question is still open, so the
  // phone must offer Send again, not show Time's up.
  assert.equal(ackOutcome({ ok: false, reason: "phase" }, true), "failed");
  assert.equal(ackOutcome({ ok: false, reason: "phase" }, false), "late");
  assert.equal(ackOutcome({ ok: false, reason: "late" }, true), "late");
  assert.equal(ackOutcome({ ok: false, reason: "kicked" }, true), "late");
});

test("ackOutcome: a busy ack while the question is open can be sent again", () => {
  // busy = the server's rate limit or a short Redis error, not a time-up:
  // the phone must offer Send again, not show Time's up.
  assert.equal(ackOutcome({ ok: false, reason: "busy" }, true), "failed");
  assert.equal(ackOutcome({ ok: false, reason: "busy" }, false), "late");
});

test("resultTone: right, partial, wrong and none", () => {
  assert.equal(resultTone(last(1)), "right");
  assert.equal(resultTone(last(0.5)), "partial");
  assert.equal(resultTone(last(0)), "wrong");
  assert.equal(resultTone(null), "none");
});

test("answerFor builds the wire answer for the question type", () => {
  assert.deepEqual(answerFor(question("SINGLE"), [2], []), {
    question: 3,
    choices: [2],
  });
  assert.deepEqual(answerFor(question("FILL_BLANK"), [], [" Mercury ", "Venus"]), {
    question: 3,
    blanks: ["Mercury", "Venus"],
  });
});

test("choiceLetter runs A..Z then AA", () => {
  assert.equal(choiceLetter(0), "A");
  assert.equal(choiceLetter(3), "D");
  assert.equal(choiceLetter(25), "Z");
  assert.equal(choiceLetter(26), "AA");
});

test("choiceColor cycles through the four choice colours", () => {
  assert.equal(choiceColor(0), choiceColor(4));
  assert.notEqual(choiceColor(0), choiceColor(1));
  assert.equal(choiceColor(2), "#E0A800");
});

test("secondsLeft counts whole seconds up, never below zero", () => {
  assert.equal(secondsLeft(10_000, 0, 0), 10);
  assert.equal(secondsLeft(10_000, 500, 0), 10);
  assert.equal(secondsLeft(10_000, 9_001, 0), 1);
  assert.equal(secondsLeft(10_000, 12_000, 0), 0);
  // deadline in server time, offset = server - phone
  assert.equal(secondsLeft(15_000, 0, 5_000), 10);
  assert.equal(secondsLeft(null, 0, 0), null);
});

test("timeRanOut: past the deadline plus the server's grace, in phone time", () => {
  assert.equal(timeRanOut(10_000, 9_999, 0), false);
  // "0 s" on the pill, still inside the grace: choices stay live.
  assert.equal(timeRanOut(10_000, 10_499, 0), false);
  assert.equal(timeRanOut(10_000, 10_500, 0), true);
  // deadline in server time, offset = server - phone
  assert.equal(timeRanOut(15_000, 10_499, 5_000), false);
  assert.equal(timeRanOut(15_000, 10_500, 5_000), true);
  assert.equal(timeRanOut(null, 99_999, 0), false);
});

test("gameNeverPlayed: ended in the lobby, or before any result, has nothing to show", () => {
  const you = (extra: Partial<LiveYou> = {}): LiveYou => ({
    playerId: "p1",
    name: "Nida",
    photo: "",
    gameScore: 0,
    place: 3,
    gapToNext: null,
    nextName: null,
    last: null,
    answeredCurrent: false,
    ...extra,
  });
  const standing = (playerId: string, gameScore: number) => ({
    playerId,
    name: playerId,
    photo: "",
    gameScore,
    place: 1,
    placeChange: 0,
  });
  const zeroFinal: LiveFinal = {
    standings: [standing("p1", 0), standing("p2", 0)],
    playedAll: false,
    gradesSaved: false,
  };
  // Ended in the lobby.
  assert.equal(gameNeverPlayed(-1, you(), zeroFinal), true);
  assert.equal(gameNeverPlayed(-1, you(), null), true);
  // Ended during the first question, before its reveal.
  assert.equal(gameNeverPlayed(0, you(), zeroFinal), true);
  assert.equal(gameNeverPlayed(0, you(), null), true);
  // Someone scored: a real final.
  const scored = { ...zeroFinal, standings: [standing("p1", 0), standing("p2", 900)] };
  assert.equal(gameNeverPlayed(0, you(), scored), false);
  // This player has a result (even a zero one): a real final.
  const last: LiveLast = {
    questionIndex: 0,
    correct: false,
    fraction: 0,
    gamePoints: 0,
    basePoints: 0,
    speedPoints: 0,
  };
  assert.equal(gameNeverPlayed(0, you({ last }), zeroFinal), false);
  // No final event yet: the player's own score decides.
  assert.equal(gameNeverPlayed(2, you({ gameScore: 500 }), null), false);
});
