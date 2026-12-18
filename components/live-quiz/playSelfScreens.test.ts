// Server-rendered markup of the Play loop's screens (no DOM: effects and
// taps do not run; what each step shows on first render does).
import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  LivePlayAnswerAck,
  LivePlayNextAck,
  LivePlayResult,
  LiveQuestion,
  LiveSettings,
  LiveState,
  LiveYou,
} from "../../interfaces/LiveQuiz";
import { PlaySelf } from "./PlaySelf";
import { PlaySelfHeader } from "./PlaySelfHeader";
import { PlaySelfResult } from "./PlaySelfResult";

const noop = () => {};

const question = (extra: Partial<LiveQuestion> = {}): LiveQuestion => ({
  index: 2,
  type: "SINGLE",
  prompt: "Which planet is closest to the Sun?",
  attachment: null,
  choices: [
    { text: "Venus", imageUrl: null },
    { text: "Mercury", imageUrl: null },
  ],
  blankCount: 0,
  buttonsOk: true,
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

const state = (extra: Partial<LiveState> = {}): LiveState => ({
  gameId: "g1",
  title: "Science quiz 3",
  phase: "play",
  settings: settings(),
  questionIndex: -1,
  questionCount: 12,
  question: null,
  openedAt: null,
  deadlineAt: null,
  serverNow: Date.now(),
  playerCount: 18,
  answeredCount: 0,
  paused: false,
  hostConnected: true,
  waitingCount: 0,
  seq: 4,
  endsAt: Date.now() + 372_000,
  ...extra,
});

const you = (extra: Partial<LiveYou> = {}): LiveYou => ({
  playerId: "p1",
  name: "Nida",
  photo: "",
  gameScore: 3420,
  place: 2,
  gapToNext: 110,
  nextName: "Beam",
  last: null,
  answeredCurrent: false,
  round: 4,
  ...extra,
});

const result = (extra: Partial<LivePlayResult> = {}): LivePlayResult => ({
  round: 4,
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

const header = (s: LiveState, y: LiveYou, lang: "en" | "th" = "en") =>
  renderToStaticMarkup(
    h(PlaySelfHeader, {
      settings: s.settings,
      endsAt: s.endsAt,
      offset: 0,
      you: y,
      timeUp: async () => false,
      lang,
    }),
  );

test("PlaySelfHeader: points, place and the time left in a TIME game", () => {
  const html = header(state(), you());
  assert.match(html, /3,420/);
  assert.match(html, /2nd/);
  assert.match(html, /06:1[12]/);
  assert.match(html, /Time left/);
});

test("PlaySelfHeader: a POINTS game shows the target with separators", () => {
  const html = header(
    state({ settings: settings({ end: "POINTS", endMinutes: null, endPoints: 5000 }), endsAt: null }),
    you(),
  );
  assert.match(html, /First to/);
  assert.match(html, /5,000/);
  assert.doesNotMatch(html, /Time left/);
});

test("PlaySelfHeader: Thai captions, and no target cell when the server sent no endsAt", () => {
  const th = header(state(), you({ place: 1 }), "th");
  assert.match(th, /คะแนน/);
  assert.match(th, /อันดับ/);
  assert.match(th, /เวลาที่เหลือ/);
  const none = header(state({ endsAt: null }), you());
  assert.doesNotMatch(none, /Time left/);
});

const res = (extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(PlaySelfResult, {
      result: result(),
      timedOut: false,
      question: question(),
      you: you(),
      onOpenItem: noop,
      onNext: noop,
      lang: "en" as const,
      ...extra,
    }),
  );

test("PlaySelfResult: right answer, points, split, the answer, place and Next", () => {
  const html = res();
  assert.match(html, /Correct/);
  assert.match(html, /\+ 900/);
  assert.match(html, /600 for the answer · 300 for speed/);
  assert.match(html, /The answer/);
  assert.match(html, />B</);
  assert.match(html, /You are 2nd/);
  assert.match(html, /3,420 points/);
  assert.match(html, />Next question</);
  assert.doesNotMatch(html, /an item/);
});

test("PlaySelfResult: wrong, partly right and a time-out read differently", () => {
  assert.match(res({ result: result({ correct: false, fraction: 0, gamePoints: 0, basePoints: 0, speedPoints: 0 }) }), /Not this time/);
  assert.match(res({ result: result({ correct: false, fraction: 0.5, gamePoints: 300, basePoints: 300, speedPoints: 0 }) }), /Partly right/);
  const late = res({ timedOut: true, result: result({ correct: false, fraction: 0, gamePoints: 0, basePoints: 0, speedPoints: 0 }) });
  assert.match(late, /No answer/);
  assert.doesNotMatch(late, /Not this time/);
});

test("PlaySelfResult: a FILL_BLANK shows the accepted words", () => {
  const html = res({
    question: question({ type: "FILL_BLANK", choices: [], blankCount: 2 }),
    result: result({ correctChoices: [], acceptedAnswers: [["น้ำ", "water"], ["fire"]] }),
  });
  assert.match(html, /น้ำ · fire/);
});

test("PlaySelfResult: an item card while holding an item; won now vs held from before", () => {
  const won = res({ you: you({ item: true }), result: result({ itemWon: true }) });
  assert.match(won, /You won an item!/);
  assert.match(won, /Tap to use it on a classmate/);
  const held = res({ you: you({ item: true }) });
  assert.match(held, /You have an item!/);
  assert.doesNotMatch(res({ you: you({ item: false }) }), /item!/);
});

test("PlaySelfResult: buttons are at least 44 px tall; Thai wording", () => {
  const html = res({ you: you({ item: true }), lang: "th" });
  assert.match(html, /ข้อต่อไป/);
  assert.match(html, /ถูกต้อง/);
  const buttons = html.match(/<button[^>]*class="[^"]*"/g) ?? [];
  assert.equal(buttons.length, 2);
  for (const b of buttons) assert.match(b, /min-h-\[44px\]|h-12/);
});

const withQuery = (el: ReturnType<typeof h>) =>
  h(QueryClientProvider, { client: new QueryClient() }, el);

test("PlaySelf: first render asks for the question and shows the header", () => {
  const html = renderToStaticMarkup(
    withQuery(
      h(PlaySelf, {
        state: state(),
        you: you(),
        offset: 0,
        playNext: () => new Promise<LivePlayNextAck>(() => {}),
        playAnswer: () => new Promise<LivePlayAnswerAck>(() => {}),
        timeUp: async () => false,
        play: noop,
        itemOpen: false,
        onOpenItem: noop,
        lang: "en",
      }),
    ),
  );
  assert.match(html, /Getting your next question…/);
  assert.match(html, /3,420/);
  assert.match(html, /06:1[12]/);
});
