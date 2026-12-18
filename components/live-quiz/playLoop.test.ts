import test from "node:test";
import assert from "node:assert/strict";
import {
  INITIAL_PLAY_LOOP,
  playLoop,
  resultWaitMs,
  msLeft,
  type PlayLoopState,
} from "./playLoop";
import type { LivePlayResult, LivePlayTurn } from "../../interfaces/LiveQuiz";

const turn = (over: Partial<LivePlayTurn> = {}): LivePlayTurn => ({
  round: 4,
  question: {
    index: 1,
    type: "SINGLE",
    prompt: "2 + 2?",
    attachment: null,
    choices: [
      { text: "3", imageUrl: null },
      { text: "4", imageUrl: null },
    ],
    blankCount: 0,
    buttonsOk: true,
  },
  openedAt: 10_000,
  deadlineAt: 30_000,
  serverNow: 10_000,
  meme: null,
  ...over,
});

const result = (over: Partial<LivePlayResult> = {}): LivePlayResult => ({
  round: 4,
  correct: true,
  fraction: 1,
  gamePoints: 900,
  basePoints: 600,
  speedPoints: 300,
  correctChoices: [1],
  acceptedAnswers: [],
  itemWon: false,
  ...over,
});

const at = (over: Partial<PlayLoopState>): PlayLoopState => ({ ...INITIAL_PLAY_LOOP, ...over });

test("starts at loading with nothing shown", () => {
  assert.deepEqual(INITIAL_PLAY_LOOP, { step: "loading", turn: null, result: null, error: null });
});

test("opened: loading → question with the turn", () => {
  const t = turn();
  assert.deepEqual(playLoop(INITIAL_PLAY_LOOP, { type: "opened", turn: t }), {
    step: "question",
    turn: t,
    result: null,
    error: null,
  });
});

test("opened: a fresh turn replaces the one on a question and clears a busy error", () => {
  const t = turn({ openedAt: 11_000 });
  const next = playLoop(at({ step: "question", turn: turn(), error: "busy" }), { type: "opened", turn: t });
  assert.equal(next.step, "question");
  assert.equal(next.turn, t);
  assert.equal(next.error, null);
});

test("opened: ignored while sending, on the result, and once over", () => {
  for (const s of [
    at({ step: "sending", turn: turn() }),
    at({ step: "result", turn: turn(), result: result() }),
    at({ step: "over" }),
  ]) {
    assert.equal(playLoop(s, { type: "opened", turn: turn({ round: 5 }) }), s);
  }
});

test("sent: question → sending and the busy error goes", () => {
  const s = at({ step: "question", turn: turn(), error: "busy" });
  assert.deepEqual(playLoop(s, { type: "sent" }), { ...s, step: "sending", error: null });
});

test("sent: ignored outside a question", () => {
  for (const step of ["loading", "sending", "result", "over"] as const) {
    const s = at({ step, turn: step === "loading" || step === "over" ? null : turn() });
    assert.equal(playLoop(s, { type: "sent" }), s);
  }
});

test("answered: sending → result with the result", () => {
  const r = result();
  const next = playLoop(at({ step: "sending", turn: turn() }), { type: "answered", result: r });
  assert.equal(next.step, "result");
  assert.equal(next.result, r);
  assert.equal(next.turn?.round, 4);
});

test("answered: also from a question (a time-up send that skipped sent)", () => {
  const next = playLoop(at({ step: "question", turn: turn() }), { type: "answered", result: result() });
  assert.equal(next.step, "result");
});

test("answered: a result for another round, or with no turn, is ignored", () => {
  const s = at({ step: "sending", turn: turn() });
  assert.equal(playLoop(s, { type: "answered", result: result({ round: 3 }) }), s);
  const loading = at({ step: "loading" });
  assert.equal(playLoop(loading, { type: "answered", result: result() }), loading);
  const over = at({ step: "over" });
  assert.equal(playLoop(over, { type: "answered", result: result() }), over);
});

test("refused round: back to loading to ask for the current question", () => {
  const next = playLoop(at({ step: "sending", turn: turn() }), { type: "refused", reason: "round" });
  assert.deepEqual(next, INITIAL_PLAY_LOOP);
});

test("refused shape: also asks for the question again", () => {
  const next = playLoop(at({ step: "sending", turn: turn() }), { type: "refused", reason: "shape" });
  assert.deepEqual(next, INITIAL_PLAY_LOOP);
});

test("refused busy: back to the question with the busy error", () => {
  const t = turn();
  const next = playLoop(at({ step: "sending", turn: t }), { type: "refused", reason: "busy" });
  assert.deepEqual(next, { step: "question", turn: t, result: null, error: "busy" });
});

test("refused busy while loading: stays loading with the busy error", () => {
  const next = playLoop(INITIAL_PLAY_LOOP, { type: "refused", reason: "busy" });
  assert.deepEqual(next, { ...INITIAL_PLAY_LOOP, error: "busy" });
});

test("refused phase or kicked: over", () => {
  for (const reason of ["phase", "kicked"] as const) {
    const next = playLoop(at({ step: "sending", turn: turn() }), { type: "refused", reason });
    assert.equal(next.step, "over");
  }
  assert.equal(playLoop(INITIAL_PLAY_LOOP, { type: "refused", reason: "phase" }).step, "over");
});

test("over stays over on any refusal", () => {
  const over = at({ step: "over" });
  for (const reason of ["round", "busy", "shape"] as const) {
    assert.equal(playLoop(over, { type: "refused", reason }), over);
  }
});

test("next: result → loading, the old turn and result cleared", () => {
  const next = playLoop(at({ step: "result", turn: turn(), result: result() }), { type: "next" });
  assert.deepEqual(next, INITIAL_PLAY_LOOP);
});

test("next: ignored outside the result", () => {
  for (const step of ["loading", "question", "sending", "over"] as const) {
    const s = at({ step, turn: step === "question" || step === "sending" ? turn() : null });
    assert.equal(playLoop(s, { type: "next" }), s);
  }
});

test("phase: any phase other than play ends the loop", () => {
  for (const phase of ["final", "ended", "lobby"] as const) {
    assert.equal(playLoop(at({ step: "question", turn: turn() }), { type: "phase", phase }).step, "over");
  }
});

test("phase play: nothing changes", () => {
  const s = at({ step: "question", turn: turn() });
  assert.equal(playLoop(s, { type: "phase", phase: "play" }), s);
});

test("resultWaitMs: 2 s, 8 s while holding an item", () => {
  assert.equal(resultWaitMs(false), 2000);
  assert.equal(resultWaitMs(true), 8000);
});

test("msLeft: the deadline on this phone's clock", () => {
  // Server 1 s ahead of the phone: offset = +1000.
  const t = turn({ deadlineAt: 30_000 });
  assert.equal(msLeft(t, 19_000, 1000), 10_000);
  assert.equal(msLeft(t, 29_000, 1000), 0);
  assert.equal(msLeft(t, 40_000, 1000), 0, "never negative");
  assert.equal(msLeft(t, 19_000, -1000), 12_000);
});

test("full loop: loading → question → sending → result → loading", () => {
  let s = INITIAL_PLAY_LOOP;
  s = playLoop(s, { type: "opened", turn: turn() });
  s = playLoop(s, { type: "sent" });
  s = playLoop(s, { type: "answered", result: result() });
  assert.equal(s.step, "result");
  s = playLoop(s, { type: "next" });
  assert.deepEqual(s, INITIAL_PLAY_LOOP);
});

test("refused round while sending keeps nothing of the old turn", () => {
  const s = playLoop(at({ step: "sending", turn: turn() }), { type: "refused", reason: "round" });
  assert.deepEqual(s, INITIAL_PLAY_LOOP);
});

test("phase final while sending ends the loop", () => {
  const s = playLoop(at({ step: "sending", turn: turn() }), { type: "phase", phase: "final" });
  assert.equal(s.step, "over");
});
