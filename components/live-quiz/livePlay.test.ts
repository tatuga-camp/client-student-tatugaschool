// LivePlay's phase switch, server-rendered with the player hook, the phone
// sound hook, the wake lock and the language query swapped for stubs (tsx
// runs this file as CommonJS, so Module._load can be patched while LivePlay
// loads). No DOM: effects and taps do not run; what each player state shows
// on first render does.
import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  LiveFinal,
  LiveQuestion,
  LiveState,
  LiveYou,
} from "../../interfaces/LiveQuiz";
import type { LivePlayerStatus } from "./useLiveQuizPlayer";

type PlayerStub = {
  status: LivePlayerStatus;
  state: LiveState | null;
  you: LiveYou | null;
  reveal: null;
  final: LiveFinal | null;
  offset: number;
  droppedBeforeState: boolean;
};

let player: PlayerStub;
let lang: "en" | "th" = "en";
const wakeLockCalls: boolean[] = [];

const stubs: Record<string, unknown> = {
  "./useLiveQuizPlayer": {
    useLiveQuizPlayer: () => ({
      ...player,
      answer: () => new Promise(() => {}),
      retry: () => {},
      leave: async () => {},
    }),
  },
  "./sound/usePhoneSound": {
    usePhoneSound: () => ({
      play: () => {},
      unlock: () => {},
      running: () => false,
      muted: false,
      setMuted: () => {},
    }),
  },
  "./useWakeLock": {
    useWakeLock: (active: boolean) => {
      wakeLockCalls.push(active);
    },
  },
  "../../react-query": {
    useGetLanguage: () => ({ data: lang }),
  },
};

const ModuleAny = Module as unknown as {
  _load: (request: string, ...rest: unknown[]) => unknown;
};
const realLoad = ModuleAny._load;
ModuleAny._load = function (request: string, ...rest: unknown[]) {
  if (request in stubs) return stubs[request];
  return realLoad.call(this, request, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { LivePlay } = require("./LivePlay") as typeof import("./LivePlay");
ModuleAny._load = realLoad;

const question = (extra: Partial<LiveQuestion> = {}): LiveQuestion => ({
  index: 3,
  type: "SINGLE",
  prompt: "Which planet is closest to the Sun?",
  attachment: null,
  choices: [
    { text: "Venus", imageUrl: null },
    { text: "Mercury", imageUrl: null },
    { text: "Mars", imageUrl: null },
    { text: "Earth", imageUrl: null },
  ],
  blankCount: 0,
  buttonsOk: true,
  ...extra,
});

const state = (extra: Partial<LiveState> = {}): LiveState => ({
  gameId: "g1",
  title: "Science quiz 3",
  phase: "open",
  settings: {
    access: "SUBJECT",
    questionOnPhones: true,
    speedBonus: true,
    sound: true,
    secondsPerQuestion: 20,
    style: "CLASSIC",
  },
  questionIndex: 3,
  questionCount: 12,
  question: question(),
  openedAt: Date.now(),
  deadlineAt: Date.now() + 20_000,
  serverNow: Date.now(),
  playerCount: 18,
  answeredCount: 0,
  paused: false,
  hostConnected: true,
  waitingCount: 0,
  seq: 1,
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
  ...extra,
});

function render(p: Partial<PlayerStub>, opts: { fromStorage?: boolean; th?: boolean } = {}) {
  player = {
    status: "live",
    state: null,
    you: null,
    reveal: null,
    final: null,
    offset: 0,
    droppedBeforeState: false,
    ...p,
  };
  lang = opts.th ? "th" : "en";
  return renderToStaticMarkup(
    h(LivePlay, {
      ticket: "t1",
      fromStorage: opts.fromStorage ?? false,
      onDropTicket: () => {},
      onKicked: () => {},
      onSignOut: () => {},
    }),
  );
}

test("LivePlay: kicked reads 'The teacher removed you from this game' and releases the wake lock", () => {
  wakeLockCalls.length = 0;
  const html = render({ status: "kicked", state: state(), you: you() });
  assert.match(html, /The teacher removed you from this game/);
  assert.doesNotMatch(html, /Mercury/);
  assert.deepEqual(wakeLockCalls, [false]);
});

test("LivePlay: the wake lock is held while playing", () => {
  wakeLockCalls.length = 0;
  render({ state: state(), you: you() });
  assert.deepEqual(wakeLockCalls, [true]);
});

test("LivePlay: the student can sign out from any screen, and the lobby offers it in words", () => {
  for (const p of [
    { status: "connecting" },
    { state: state({ phase: "lobby", questionIndex: -1, question: null }), you: you() },
    { state: state(), you: you() },
    { status: "kicked", state: state(), you: you() },
  ] as Partial<PlayerStub>[]) {
    assert.match(render(p), /aria-label="Sign out"/);
  }
  const lobby = state({ phase: "lobby", questionIndex: -1, question: null });
  assert.match(render({ state: lobby, you: you() }), /Not you\? Sign out/);
  assert.match(render({ state: lobby, you: you() }, { th: true }), /ไม่ใช่คุณ\? ออกจากระบบ/);
});

test("LivePlay: before any state it shows Connecting", () => {
  const html = render({ status: "connecting" });
  assert.match(html, /Connecting…/);
});

test("LivePlay: an open question not yet answered shows its choices and the seconds", () => {
  const html = render({ state: state(), you: you() });
  assert.match(html, /Mercury/);
  assert.match(html, /Which planet is closest to the Sun\?/);
  assert.doesNotMatch(html, /Answer sent/);
});

test("LivePlay: answeredCurrent during open (a reload) shows Answer sent, not the choices", () => {
  const html = render({ state: state(), you: you({ answeredCurrent: true }) });
  assert.match(html, /Answer sent/);
  assert.doesNotMatch(html, /aria-label="[^"]*Mercury/);
});

test("LivePlay: past the deadline with no closed state (teacher offline) the choices go", () => {
  const html = render({
    state: state({ openedAt: Date.now() - 30_000, deadlineAt: Date.now() - 5_000 }),
    you: you(),
  });
  assert.match(html, /Time&#x27;s up!|Time's up!/);
  assert.doesNotMatch(html, /aria-label="[^"]*Mercury/);
});

test("LivePlay: closed without an answer reads Time's up and no answer sent", () => {
  const html = render({ state: state({ phase: "closed" }), you: you() });
  assert.match(html, /Time&#x27;s up!|Time's up!/);
  assert.match(html, /No answer was sent for this one/);
});

test("LivePlay: the teacher's screen offline shows Waiting for the teacher", () => {
  const html = render({ state: state({ hostConnected: false }), you: you() });
  assert.match(html, /Waiting for the teacher/);
});

test("LivePlay: a reveal that comes before this player's `you` holds Answer sent, not No answer", () => {
  const html = render({
    state: state({ phase: "reveal" }),
    you: you({
      answeredCurrent: true,
      last: {
        questionIndex: 2,
        correct: true,
        fraction: 1,
        gamePoints: 900,
        basePoints: 600,
        speedPoints: 300,
      },
    }),
  });
  assert.match(html, /Answer sent/);
  assert.doesNotMatch(html, /No answer/);
});

test("LivePlay: the reveal with this question's result shows the points won", () => {
  const html = render({
    state: state({ phase: "reveal" }),
    you: you({
      answeredCurrent: true,
      last: {
        questionIndex: 3,
        correct: true,
        fraction: 1,
        gamePoints: 940,
        basePoints: 600,
        speedPoints: 340,
      },
    }),
  });
  assert.match(html, /\+ 940/);
  assert.match(html, /Correct/);
});

test("LivePlay: watch shows Watch the big screen", () => {
  const html = render({
    state: state({
      phase: "watch",
      question: question({
        attachment: { url: "https://x/clip.mp4", name: "clip", kind: "VIDEO", mimeType: "video/mp4" },
      }),
    }),
    you: you(),
  });
  assert.match(html, /Watch the big screen/);
});

test("LivePlay: a game ended in the lobby reads This game is over, with no place", () => {
  const html = render({
    state: state({ phase: "final", questionIndex: -1, question: null }),
    you: you({ gameScore: 0 }),
    final: { standings: [], playedAll: false, gradesSaved: false },
  });
  assert.match(html, /This game is over/);
});

test("LivePlay: dropped mid-game while the game runs offers Try again", () => {
  const html = render({ status: "gone", state: state(), you: you() });
  assert.match(html, /This game is over/);
  assert.match(html, /Try again/);
});

test("LivePlay: a fresh ticket that is refused shows the join failure and Try again", () => {
  const html = render({ status: "gone" }, { fromStorage: false });
  assert.match(html, /Try again/);
});

test("LivePlay: Thai text on the open question and the kicked screen", () => {
  const open = render({ state: state({ hostConnected: false }), you: you() }, { th: true });
  assert.match(open, /กำลังรอครู…/);
  const kicked = render({ status: "kicked", state: state(), you: you() }, { th: true });
  assert.match(kicked, /ครูนำคุณออกจากเกมนี้แล้ว/);
});

test("LivePlay: reconnecting during open keeps the choices and shows the Reconnecting strip", () => {
  const html = render({ status: "reconnecting", state: state(), you: you() });
  assert.match(html, /Reconnecting…/);
  assert.match(html, /aria-label="[^"]*Mercury/);
  assert.doesNotMatch(html, /Answer sent|Time&#x27;s up/);
});

test("LivePlay: board shows own place and the gap to the player above", () => {
  const html = render({
    state: state({ phase: "board" }),
    you: you({
      place: 2,
      gapToNext: 110,
      nextName: "Beam",
      answeredCurrent: true,
      last: { questionIndex: 3, correct: true, fraction: 1, gamePoints: 940, basePoints: 940, speedPoints: 0 },
    }),
  });
  assert.match(html, /2nd/);
  assert.match(html, /110 behind Beam/);
  // No speed bonus earned: no "for the answer · for speed" split line.
  assert.doesNotMatch(html, /for speed/);
});

test("LivePlay: the intro of the next question ignores the last question's answeredCurrent", () => {
  // The new state comes before the refreshed `you` (server order).
  const html = render({
    state: state({ phase: "intro", questionIndex: 4, question: question({ index: 4 }) }),
    you: you({ answeredCurrent: true }),
  });
  assert.match(html, /Question 5 of 12/);
  assert.doesNotMatch(html, /Answer sent/);
});

const lastOk = { questionIndex: 3, correct: true, fraction: 1, gamePoints: 940, basePoints: 940, speedPoints: 0 };

test("LivePlay: a Classic result never shows an item card, even if you.item leaks in", () => {
  for (const phase of ["reveal", "board"] as const) {
    for (const item of [undefined, false, true]) {
      const html = render({
        state: state({ phase }),
        you: you({ answeredCurrent: true, last: lastOk, item }),
      });
      assert.doesNotMatch(html, /You won an item/);
      assert.match(html, /You are 2nd/);
    }
  }
});

test("LivePlay: a Classic header keeps n / total", () => {
  const html = render({ state: state({ phase: "open" }), you: you() });
  assert.match(html, /4 \/ 12/);
});

const playState = (extra: Partial<LiveState> = {}) =>
  state({
    phase: "play",
    settings: { ...state().settings, style: "PLAY", end: "TIME", endMinutes: 10, endPoints: null },
    questionIndex: -1,
    question: null,
    openedAt: null,
    deadlineAt: null,
    endsAt: Date.now() + 372_000,
    ...extra,
  });

test("LivePlay: at play the phone runs its own loop on the blue background", () => {
  const html = render({ state: playState(), you: you({ round: 0 }) });
  assert.match(html, /Getting your next question…/);
  assert.match(html, /3,420/);
  assert.match(html, /06:1[12]/);
  assert.match(html, /from-primary-color-focus/);
  // The teacher's screen is not needed in Play: no "Waiting for the teacher".
  const away = render({ state: playState({ hostConnected: false }), you: you() });
  assert.doesNotMatch(away, /Waiting for the teacher/);
});

test("LivePlay: a Play game at final shows the final place (questionIndex stays -1)", () => {
  const final = {
    standings: [{ playerId: "p1", name: "Nida", photo: "", gameScore: 3420, place: 2, placeChange: 0 }],
    playedAll: false,
    gradesSaved: false,
  };
  const html = render({ state: playState({ phase: "final" }), you: you({ round: 6 }), final });
  assert.match(html, /You finished 2nd/);
  // Ended before anyone played: the plain message.
  const none = render({
    state: playState({ phase: "final" }),
    you: you({ round: 0, gameScore: 0 }),
    final: { ...final, standings: [{ ...final.standings[0], gameScore: 0 }] },
  });
  assert.doesNotMatch(none, /You finished/);
});

test("LivePlay: a Classic game ended in the lobby still shows the plain message", () => {
  const html = render({ state: state({ phase: "final", questionIndex: -1, question: null }), you: you() });
  assert.doesNotMatch(html, /You finished/);
});
