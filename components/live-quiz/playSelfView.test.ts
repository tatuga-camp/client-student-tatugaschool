import test from "node:test";
import assert from "node:assert/strict";
import type {
  LiveFinal,
  LivePlayResult,
  LivePlayTurn,
  LiveQuestion,
  LiveSettings,
  LiveYou,
} from "../../interfaces/LiveQuiz";
import {
  clockLabel,
  NEXT_RETRY_MS,
  playAnswerFor,
  playNeverPlayed,
  playResultTone,
  shouldSendTimeUp,
  targetLabel,
  TIME_UP_RESEND_MS,
  timeLeftMs,
} from "./playSelfView";

const question = (extra: Partial<LiveQuestion> = {}): LiveQuestion => ({
  index: 2,
  type: "SINGLE",
  prompt: "p",
  attachment: null,
  choices: [
    { text: "a", imageUrl: null },
    { text: "b", imageUrl: null },
  ],
  blankCount: 0,
  buttonsOk: true,
  ...extra,
});

const turn = (extra: Partial<LivePlayTurn> = {}): LivePlayTurn => ({
  round: 7,
  question: question(),
  openedAt: 1000,
  deadlineAt: 21_000,
  serverNow: 1000,
  meme: null,
  ...extra,
});

const result = (extra: Partial<LivePlayResult> = {}): LivePlayResult => ({
  round: 7,
  correct: true,
  fraction: 1,
  gamePoints: 900,
  basePoints: 600,
  speedPoints: 300,
  correctChoices: [1],
  acceptedAnswers: [],
  itemWon: false,
  ...extra,
});

const settings = (extra: Partial<LiveSettings> = {}): LiveSettings => ({
  access: "SUBJECT",
  questionOnPhones: true,
  speedBonus: true,
  sound: true,
  secondsPerQuestion: 20,
  style: "PLAY",
  end: "TIME",
  endMinutes: 10,
  endPoints: null,
  ...extra,
});

const you = (extra: Partial<LiveYou> = {}): LiveYou => ({
  playerId: "p1",
  name: "Nida",
  photo: "",
  gameScore: 0,
  place: 1,
  gapToNext: null,
  nextName: null,
  last: null,
  answeredCurrent: false,
  ...extra,
});

test("constants: play:time again every 2 s", () => {
  assert.equal(TIME_UP_RESEND_MS, 2000);
  assert.ok(NEXT_RETRY_MS >= 1000);
});

test("clockLabel: mm:ss rounded up, never below 00:00", () => {
  assert.equal(clockLabel(372_000), "06:12");
  assert.equal(clockLabel(371_001), "06:12");
  assert.equal(clockLabel(600_000), "10:00");
  assert.equal(clockLabel(999), "00:01");
  assert.equal(clockLabel(0), "00:00");
  assert.equal(clockLabel(-5000), "00:00");
  assert.equal(clockLabel(20 * 60_000), "20:00");
});

test("timeLeftMs: from endsAt and the clock offset; null without endsAt", () => {
  // offset = server - phone: the phone is 500 ms behind.
  assert.equal(timeLeftMs(10_000, 4_000, 500), 5_500);
  assert.equal(timeLeftMs(10_000, 20_000, 0), 0);
  assert.equal(timeLeftMs(null, 0, 0), null);
  assert.equal(timeLeftMs(undefined, 0, 0), null);
});

test("targetLabel: TIME is the countdown, POINTS the target with separators", () => {
  assert.equal(targetLabel(settings(), 372_000, 0, 0), "06:12");
  assert.equal(targetLabel(settings({ end: "POINTS", endMinutes: null, endPoints: 5000 }), null, 0, 0), "5,000");
  // TIME before endsAt is known, Classic, or an old server: nothing.
  assert.equal(targetLabel(settings(), null, 0, 0), null);
  assert.equal(targetLabel(settings({ style: "CLASSIC", end: null, endMinutes: null }), null, 0, 0), null);
  assert.equal(targetLabel(settings({ end: "POINTS", endPoints: null }), null, 0, 0), null);
});

test("shouldSendTimeUp: at 0, then again only 2 s after the last send", () => {
  assert.equal(shouldSendTimeUp(1, null, 0), false);
  assert.equal(shouldSendTimeUp(0, null, 0), true);
  assert.equal(shouldSendTimeUp(0, 1000, 2999), false);
  assert.equal(shouldSendTimeUp(0, 1000, 3000), true);
  assert.equal(shouldSendTimeUp(null, null, 0), false);
});

test("playAnswerFor: choices for SINGLE/MULTIPLE, trimmed blanks for FILL_BLANK, with the round", () => {
  assert.deepEqual(playAnswerFor(turn(), [1], []), { round: 7, choices: [1] });
  const blank = turn({ question: question({ type: "FILL_BLANK", choices: [], blankCount: 2 }) });
  assert.deepEqual(playAnswerFor(blank, [], [" a ", "b", "extra"]), { round: 7, blanks: ["a", "b"] });
});

test("playResultTone: a time-out with nothing scored is no answer, else by fraction", () => {
  assert.equal(playResultTone(result(), false), "right");
  assert.equal(playResultTone(result({ correct: false, fraction: 0.5 }), false), "partial");
  assert.equal(playResultTone(result({ correct: false, fraction: 0, gamePoints: 0 }), false), "wrong");
  assert.equal(playResultTone(result({ correct: false, fraction: 0, gamePoints: 0 }), true), "none");
  assert.equal(playResultTone(null, false), "none");
});

test("playNeverPlayed: a Play game counts as played once a round is done or anyone scored", () => {
  assert.equal(playNeverPlayed(you(), null), true);
  assert.equal(playNeverPlayed(you({ round: 0 }), null), true);
  assert.equal(playNeverPlayed(you({ round: 3 }), null), false);
  assert.equal(playNeverPlayed(you({ gameScore: 200 }), null), false);
  const final: LiveFinal = {
    standings: [{ playerId: "p2", name: "B", photo: "", gameScore: 900, place: 1, placeChange: 0 }],
    playedAll: false,
    gradesSaved: false,
  };
  assert.equal(playNeverPlayed(you(), final), false);
  assert.equal(
    playNeverPlayed(you(), { ...final, standings: [{ ...final.standings[0], gameScore: 0 }] }),
    true,
  );
});
