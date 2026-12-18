import test from "node:test";
import assert from "node:assert/strict";
import {
  countedScore,
  notePoints,
  FACE_COUNT,
  isMemeRound,
  memeFaceIndex,
  prankText,
  questionLabel,
  repeatsGame,
} from "./playPrank";
import type {
  LiveItemEvent,
  LiveQuestion,
  LiveState,
  LiveYou,
} from "../../interfaces/LiveQuiz";

const question = (type: LiveQuestion["type"] = "SINGLE"): LiveQuestion => ({
  index: 0,
  type,
  prompt: "p",
  attachment: null,
  choices: [],
  blankCount: 0,
  buttonsOk: true,
});

const state = (over: Partial<LiveState> = {}, end?: "ONCE" | "TIME" | "POINTS"): LiveState => ({
  gameId: "g",
  title: "t",
  phase: "open",
  settings: {
    access: "SUBJECT",
    questionOnPhones: true,
    speedBonus: true,
    sound: true,
    secondsPerQuestion: 20,
    style: "PLAY",
    ...(end ? { end } : {}),
  },
  questionIndex: 3,
  questionCount: 5,
  question: question(),
  openedAt: null,
  deadlineAt: null,
  serverNow: 0,
  playerCount: 3,
  answeredCount: 0,
  paused: false,
  hostConnected: true,
  waitingCount: 0,
  seq: 1,
  ...over,
});

const you = (prank: LiveYou["prank"]): LiveYou => ({
  playerId: "p1",
  name: "Ann",
  photo: "",
  gameScore: 100,
  place: 1,
  gapToNext: null,
  nextName: null,
  last: null,
  answeredCurrent: false,
  prank,
});

const prank = { kind: "meme" as const, byName: "Mali", questionIndex: 3 };

const event = (over: Partial<LiveItemEvent> = {}): LiveItemEvent => ({
  id: "e1",
  kind: "steal",
  by: { playerId: "p2", name: "Mali", photo: "", before: 100, after: 300 },
  to: { playerId: "p1", name: "Ann", photo: "", before: 500, after: 300 },
  amount: 200,
  questionIndex: 2,
  at: 1,
  ...over,
});

test("isMemeRound: prank for the round on screen, not a fill-in", () => {
  assert.equal(isMemeRound(you(prank), state()), true);
});

test("isMemeRound: no prank, no you, or a missing field (old server)", () => {
  assert.equal(isMemeRound(null, state()), false);
  assert.equal(isMemeRound(you(null), state()), false);
  assert.equal(isMemeRound(you(undefined), state()), false);
});

test("isMemeRound: another round is not a meme round", () => {
  assert.equal(isMemeRound(you(prank), state({ questionIndex: 4 })), false);
  assert.equal(isMemeRound(you({ ...prank, questionIndex: 2 }), state()), false);
});

test("isMemeRound: a fill-in question is never a meme round", () => {
  assert.equal(isMemeRound(you(prank), state({ question: question("FILL_BLANK") })), false);
});

test("isMemeRound: no question on screen is not a meme round", () => {
  assert.equal(isMemeRound(you(prank), state({ question: null })), false);
});

test("prankText: names the prankster for each kind, in both languages", () => {
  for (const lang of ["en", "th"] as const) {
    const lines = [
      prankText(event(), lang),
      prankText(event({ kind: "swap", amount: 0 }), lang),
      prankText(event({ kind: "meme", amount: 0 }), lang),
    ];
    for (const line of lines) assert.ok(line.includes("Mali"), line);
    assert.equal(new Set(lines).size, 3);
  }
  assert.equal(prankText(event(), "en"), "Mali stole 200 points from you");
});

test("prankText: a steal that found nothing says so, never 0 points", () => {
  const line = prankText(event({ amount: 0 }), "en");
  assert.ok(!line.includes("0 points"), line);
  assert.ok(line.includes("Mali"));
});

test("memeFaceIndex: always 0 to 5, steady for the same input", () => {
  for (let round = 0; round < 30; round++) {
    for (let choice = 0; choice < 12; choice++) {
      const i = memeFaceIndex(round, choice);
      assert.ok(Number.isInteger(i) && i >= 0 && i < FACE_COUNT);
      assert.equal(i, memeFaceIndex(round, choice));
    }
  }
});

test("memeFaceIndex: six buttons in a round show six different faces", () => {
  for (let round = 0; round < 12; round++) {
    const faces = new Set(Array.from({ length: 6 }, (_, c) => memeFaceIndex(round, c)));
    assert.equal(faces.size, 6);
  }
});

test("memeFaceIndex: the faces change from round to round", () => {
  assert.notEqual(memeFaceIndex(0, 0), memeFaceIndex(1, 0));
});

test("memeFaceIndex: survives a negative input", () => {
  const i = memeFaceIndex(-3, -1);
  assert.ok(i >= 0 && i < FACE_COUNT);
});

test("repeatsGame: TIME and POINTS repeat, ONCE and missing do not", () => {
  assert.equal(repeatsGame(state({}, "TIME")), true);
  assert.equal(repeatsGame(state({}, "POINTS")), true);
  assert.equal(repeatsGame(state({}, "ONCE")), false);
  assert.equal(repeatsGame(state()), false);
});

test("questionLabel: a total in a normal game, none in a repeating one", () => {
  assert.equal(questionLabel(state(), "en"), "4 / 5");
  assert.equal(questionLabel(state({}, "TIME"), "en"), "Question 4");
  assert.equal(questionLabel(state({ questionIndex: 6 }, "POINTS"), "en"), "Question 7");
  assert.equal(questionLabel(state({}, "TIME"), "th"), "ข้อที่ 4");
});

test("questionLabel: the long form for the intro", () => {
  assert.equal(questionLabel(state(), "en", true), "Question 4 of 5");
  assert.equal(questionLabel(state({}, "TIME"), "en", true), "Question 4");
});

test("countedScore: runs from before to after and lands exactly", () => {
  assert.equal(countedScore(500, 300, 0), 500);
  assert.equal(countedScore(500, 300, 0.5), 400);
  assert.equal(countedScore(500, 300, 1), 300);
  assert.equal(countedScore(500, 300, 2), 300);
  assert.equal(countedScore(100, 300.5, 1), 300.5);
  assert.equal(countedScore(100, 300, -1), 100);
});

test("notePoints: steal and swap show numbers, meme does not", () => {
  assert.equal(notePoints(event()), true);
  assert.equal(notePoints(event({ kind: "swap" })), true);
  assert.equal(notePoints(event({ kind: "meme" })), false);
});
