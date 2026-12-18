// Server-rendered markup of the phone's playing screens (node:test has no
// DOM, so effects and taps are not exercised here; layout classes and the
// text each state shows are).
import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  LivePlayTurn,
  LiveQuestion,
  LiveReveal,
  LiveState,
  LiveYou,
} from "../../interfaces/LiveQuiz";
import { PlayBlanks } from "./PlayBlanks";
import { PlayChoices } from "./PlayChoices";
import { PlayQuestion } from "./PlayQuestion";
import { avatarMotion, PlayResult } from "./PlayResult";
import { PlaySent } from "./PlaySent";
import { PlayWatch } from "./PlayWatch";
import { PlayWaiting } from "./PlayWaiting";
import { PlayIntro } from "./PlayIntro";
import { PrankNote } from "./PrankNote";
import { PlayFinal } from "./PlayFinal";
import { ReconnectStrip } from "./ReconnectStrip";
import { liveAvatarMood } from "./LiveAvatar";

const noop = () => {};

const choices = (n: number, withText = true) =>
  Array.from({ length: n }, (_, i) => ({
    text: withText ? `Choice text ${i}` : "",
    imageUrl: null,
  }));

const question = (extra: Partial<LiveQuestion> = {}): LiveQuestion => ({
  index: 3,
  type: "SINGLE",
  prompt: "Which planet is closest to the Sun?",
  attachment: null,
  choices: choices(4),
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
  openedAt: 0,
  deadlineAt: 20_000,
  serverNow: 0,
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
  last: {
    questionIndex: 3,
    correct: true,
    fraction: 1,
    gamePoints: 940,
    basePoints: 600,
    speedPoints: 340,
  },
  answeredCurrent: true,
  ...extra,
});

// The zoom Sheet reads the language through react-query.
const withQuery = (el: ReturnType<typeof h>) =>
  h(QueryClientProvider, { client: new QueryClient() }, el);

const renderQuestion = (
  q: LiveQuestion,
  lang: "en" | "th" = "en",
  draft = { picked: [] as number[], blanks: [] as string[], sending: false, failed: false },
  ready = false,
  questionOnPhones = true,
) =>
  renderToStaticMarkup(
    withQuery(h(PlayQuestion, {
      state: state({ question: q, settings: { ...state().settings, questionOnPhones } }),
      question: q,
      now: 0,
      offset: 0,
      draft,
      ready,
      onTap: noop,
      onBlanks: noop,
      onSend: noop,
      lang,
    })),
  );

const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

test("PlayQuestion: question off shows the big-screen line and letter buttons", () => {
  const html = renderQuestion(
    question({ prompt: "", choices: choices(4, false) }),
    "en",
    undefined,
    false,
    false,
  );
  assert.match(html, /Read the question on the big screen/);
  assert.match(html, /grid grid-cols-2/);
  assert.match(html, /auto-rows-fr/, "four choices fill a 2 x 2 grid");
  for (const letter of ["A", "B", "C", "D"]) {
    assert.match(html, new RegExp(`aria-label="Choice ${letter}"`));
  }
});

test("PlayQuestion: question on with an empty prompt keeps the choice texts", () => {
  // A picture-only question: the setting decides, not the empty prompt.
  const html = renderQuestion(question({ prompt: "" }));
  assert.doesNotMatch(html, /Read the question on the big screen/);
  assert.match(html, />Choice text 2</);
  assert.match(html, /aria-label="Choice C: Choice text 2"/);
  assert.doesNotMatch(html, /grid grid-cols-2/);
});

test("PlayChoices: 20 letter-only choices use a two-column grid that is not stretched", () => {
  const q = question({ prompt: "", choices: choices(20, false) });
  const html = renderToStaticMarkup(
    h(PlayChoices, { question: q, picked: [], onTap: noop, locked: false, lettersOnly: true, lang: "en" }),
  );
  assert.equal(count(html, /<button/g), 20);
  assert.match(html, /aria-label="Choice T"/);
  assert.match(html, /grid grid-cols-2/);
  assert.doesNotMatch(html, /auto-rows-fr/);
});

test("PlayChoices: SINGLE fades the others after a tap; MULTIPLE shows ticks", () => {
  const single = renderToStaticMarkup(
    h(PlayChoices, { question: question(), picked: [1], onTap: noop, locked: true, lettersOnly: false, lang: "en" }),
  );
  assert.equal(count(single, /opacity-40/g), 3);
  assert.equal(count(single, /aria-pressed="true"/g), 1);
  const multiple = renderToStaticMarkup(
    h(PlayChoices, {
      question: question({ type: "MULTIPLE" }),
      picked: [0, 2],
      onTap: noop,
      locked: false,
      lettersOnly: false,
      lang: "en",
    }),
  );
  assert.doesNotMatch(multiple, /opacity-40/);
  assert.equal(count(multiple, /aria-pressed="true"/g), 2);
});

test("PlayQuestion: a 5000-character Thai prompt sits in a capped, scrolling box", () => {
  const prompt = "ข้อใดถูกต้องที่สุดเกี่ยวกับดาวพุธ".repeat(160).slice(0, 5000);
  const html = renderQuestion(question({ prompt }), "th");
  assert.ok(html.includes(prompt));
  assert.match(html, /max-h-\[35dvh\][^"]*overflow-y-auto/);
  assert.match(html, /\[overflow-wrap:anywhere\]/);
});

test("PlayQuestion: MULTIPLE has a Send button, disabled until ready", () => {
  const q = question({ type: "MULTIPLE" });
  const off = renderQuestion(q);
  assert.match(off, /Pick every right answer, then Send/);
  assert.match(off, /<button[^>]*disabled=""[^>]*>Send<\/button>/);
  const on = renderQuestion(q, "en", { picked: [1], blanks: [], sending: false, failed: false }, true);
  assert.doesNotMatch(on, /<button[^>]*disabled=""[^>]*>Send<\/button>/);
  assert.match(on, />Send<\/button>/);
});

test("PlayQuestion: SINGLE has no Send button", () => {
  assert.doesNotMatch(renderQuestion(question()), />Send<\/button>/);
});

test("PlayQuestion: FILL_BLANK draws one 16 px box per blank, in both modes", () => {
  for (const prompt of ["Fill in: __ and __", ""]) {
    const html = renderQuestion(
      question({ type: "FILL_BLANK", prompt, choices: [], blankCount: 2, buttonsOk: false }),
      "en",
      undefined,
      false,
      prompt !== "",
    );
    assert.equal(count(html, /<input/g), 2);
    // text-base is 16 px: iPhone does not zoom in on focus.
    assert.match(html, /<input[^>]*class="[^"]*text-base/);
    assert.match(html, /Blank 2/);
  }
});

test("PlayBlanks: a FILL_BLANK with no blanks draws no box and Send is ready", () => {
  const q = question({ type: "FILL_BLANK", choices: [], blankCount: 0, buttonsOk: false });
  const html = renderToStaticMarkup(
    h(PlayBlanks, {
      question: q,
      blanks: [],
      onChange: noop,
      onSend: noop,
      ready: true,
      locked: false,
      sending: false,
      lang: "en",
    }),
  );
  assert.equal(count(html, /<input/g), 0);
  assert.doesNotMatch(html, /<button[^>]*disabled=""[^>]*>Send<\/button>/);
  assert.match(html, />Send<\/button>/);
});

test("PlayQuestion: a failed send shows the retry line", () => {
  const html = renderQuestion(question(), "en", {
    picked: [],
    blanks: [],
    sending: false,
    failed: true,
  });
  assert.match(html, /Could not send that answer/);
});

test("PlayQuestion: an attachment with no URL left draws nothing and does not crash", () => {
  const html = renderQuestion(
    question({ attachment: { url: "", name: "gone.png", kind: "IMAGE", mimeType: "image/png" } }),
  );
  assert.doesNotMatch(html, /<img/);
});

test("PlayQuestion: a picture shows with tap to zoom; a PDF is a button", () => {
  const img = renderQuestion(
    question({ attachment: { url: "https://x/p.png", name: "p.png", kind: "IMAGE", mimeType: "image/png" } }),
  );
  assert.match(img, /<img[^>]*src="https:\/\/x\/p.png"/);
  assert.match(img, /Tap to zoom/);
  const pdf = renderQuestion(
    question({ attachment: { url: "https://x/a.pdf", name: "a.pdf", kind: "PDF", mimeType: "application/pdf" } }),
  );
  assert.match(pdf, /Open the PDF/);
  assert.match(pdf, /a\.pdf/);
});

test("PlayWatch: the clip is not loaded until the tap, and plays inline", () => {
  const html = renderToStaticMarkup(
    h(PlayWatch, {
      attachment: { url: "https://x/v.mp4", name: "v.mp4", kind: "VIDEO", mimeType: "video/mp4" },
      lang: "en",
    }),
  );
  assert.match(html, /Watch the big screen/);
  assert.match(html, /<video[^>]*playsInline|<video[^>]*playsinline/);
  assert.match(html, /<video[^>]*preload="none"/);
  assert.doesNotMatch(html, /autoplay/i);
  assert.match(html, /Play the clip on my phone/);
  const audio = renderToStaticMarkup(
    h(PlayWatch, {
      attachment: { url: "https://x/a.mp3", name: "a.mp3", kind: "AUDIO", mimeType: "audio/mpeg" },
      lang: "th",
    }),
  );
  assert.match(audio, /<audio[^>]*controls/);
  assert.match(audio, /ดูที่จอใหญ่/);
});

test("PlayQuestion: a clip's play button stays in open, in both modes, and loads nothing before the tap", () => {
  const video = { url: "https://x/v.mp4", name: "v.mp4", kind: "VIDEO" as const, mimeType: "video/mp4" };
  const audio = { url: "https://x/a.mp3", name: "a.mp3", kind: "AUDIO" as const, mimeType: "audio/mpeg" };
  for (const onPhones of [true, false]) {
    const v = renderQuestion(question({ attachment: video }), "en", undefined, false, onPhones);
    assert.match(v, /Play the clip on my phone/, `video, question on phones ${onPhones}`);
    assert.match(v, /<video[^>]*preload="none"/);
    assert.match(v, /<video[^>]*playsInline|<video[^>]*playsinline/);
    assert.doesNotMatch(v, /autoplay/i);
    // The choices are still there next to the clip.
    assert.equal(count(v, /aria-label="Choice [A-D]/g), 4);
    const a = renderQuestion(question({ attachment: audio }), "th", undefined, false, onPhones);
    assert.match(a, /<audio[^>]*preload="none"/, `audio, question on phones ${onPhones}`);
    assert.doesNotMatch(a, /autoplay/i);
  }
  // A clip whose file is gone draws no player and no button.
  const gone = renderQuestion(question({ attachment: { ...video, url: "" } }));
  assert.doesNotMatch(gone, /<video|Play the clip/);
});

test("PlaySent: sent shows the letters sent; not sent shows Time's up", () => {
  const sent = renderToStaticMarkup(
    h(PlaySent, { sent: true, open: true, question: question({ type: "MULTIPLE" }), picked: [0, 2], blanks: [], lang: "en" }),
  );
  assert.match(sent, /Answer sent/);
  assert.match(sent, />A</);
  assert.match(sent, />C</);
  assert.match(sent, /Waiting for everyone else/);
  const late = renderToStaticMarkup(
    h(PlaySent, { sent: false, open: false, question: question(), picked: [], blanks: [], lang: "en" }),
  );
  assert.match(late, /Time&#x27;s up!/);
  assert.match(late, /No answer was sent for this one/);
});

test("PlaySent: an answer still on its way after the close reads Sending, not Time's up", () => {
  const html = renderToStaticMarkup(
    h(PlaySent, {
      sent: false,
      sending: true,
      open: false,
      question: question(),
      picked: [1],
      blanks: [],
      lang: "en",
    }),
  );
  assert.match(html, /Sending…/);
  assert.doesNotMatch(html, /Time&#x27;s up!/);
  assert.doesNotMatch(html, /No answer was sent for this one/);
  const th = renderToStaticMarkup(
    h(PlaySent, { sent: false, sending: true, open: false, question: question(), picked: [], blanks: [], lang: "th" }),
  );
  assert.match(th, /กำลังส่ง…/);
  assert.doesNotMatch(th, /หมดเวลา/);
});

const result = (y: LiveYou, reveal: LiveReveal | null = null, phase: LiveState["phase"] = "reveal") =>
  renderToStaticMarkup(
    h(PlayResult, { state: state({ phase }), you: y, reveal, play: noop, lang: "en" }),
  );

test("PlayResult: points won, the split only with speed points, place and gap", () => {
  const html = result(you());
  assert.match(html, /Correct/);
  assert.match(html, /\+ 940/);
  assert.match(html, /600 for the answer · 340 for speed/);
  assert.match(html, /You are 2nd/);
  assert.match(html, /110 behind Beam/);

  const noSpeed = result(
    you({ last: { questionIndex: 3, correct: true, fraction: 1, gamePoints: 600, basePoints: 600, speedPoints: 0 } }),
  );
  assert.doesNotMatch(noSpeed, /for speed/);
});

test("PlayResult: a `last` from an earlier question reads as no answer", () => {
  const html = result(
    you({ last: { questionIndex: 2, correct: true, fraction: 1, gamePoints: 900, basePoints: 600, speedPoints: 300 } }),
  );
  assert.match(html, /No answer/);
  assert.match(html, /\+ 0/);
  assert.doesNotMatch(html, /for speed/);
});

test("PlayResult: partial and wrong answers", () => {
  const partial = result(
    you({ last: { questionIndex: 3, correct: false, fraction: 0.5, gamePoints: 300, basePoints: 300, speedPoints: 0 } }),
  );
  assert.match(partial, /Partly right/);
  const wrong = result(
    you({ last: { questionIndex: 3, correct: false, fraction: 0, gamePoints: 0, basePoints: 0, speedPoints: 0 } }),
  );
  assert.match(wrong, /Not this time/);
});

const MASCOT_PHOTO = "https://storage.tatugaschool.com/AVATAR/animation/mascot_16/original.png";
const REAL_PHOTO = "https://storage.tatugaschool.com/students/s1.jpg";

test("LiveAvatar: no mascot mood clip when the device asks for reduced motion", () => {
  const media = (matches: boolean) => () => ({ matches });
  assert.equal(liveAvatarMood("happy", media(false)), "happy");
  assert.equal(liveAvatarMood("sad", media(false)), "sad");
  assert.equal(liveAvatarMood("happy", media(true)), undefined);
  assert.equal(liveAvatarMood("sad", media(true)), undefined);
  assert.equal(liveAvatarMood(undefined, media(false)), undefined);
  // Server render (no matchMedia): the mood passes through; the clip only
  // ever starts in an effect on the client.
  assert.equal(liveAvatarMood("happy", undefined), "happy");
});

test("PlayResult: a mascot bounces or shakes; a photo student's picture stays still", () => {
  assert.equal(avatarMotion(MASCOT_PHOTO, "wrong"), "lq-shake");
  assert.equal(avatarMotion(MASCOT_PHOTO, "right"), "lq-pop");
  assert.equal(avatarMotion(MASCOT_PHOTO, "none"), "lq-pop");
  for (const tone of ["right", "partial", "wrong", "none"] as const) {
    assert.equal(avatarMotion(REAL_PHOTO, tone), "");
    assert.equal(avatarMotion("", tone), "");
  }
  // Rendered: a student with no mascot gets a plain wrapper.
  const wrong = result(
    you({ last: { questionIndex: 3, correct: false, fraction: 0, gamePoints: 0, basePoints: 0, speedPoints: 0 } }),
  );
  assert.doesNotMatch(wrong, /lq-shake/);
  assert.doesNotMatch(result(you()), /lq-pop/);
});

test("PlayResult: the right answer shows only from the reveal for this question", () => {
  const stale: LiveReveal = {
    questionIndex: 2,
    correctChoices: [1],
    acceptedAnswers: [],
    choiceCounts: [0, 1, 0, 0],
    top: [],
  };
  assert.doesNotMatch(result(you(), stale), /The answer/);
  const current = { ...stale, questionIndex: 3 };
  const html = result(you(), current);
  assert.match(html, /The answer/);
  assert.match(html, />B</);
});

test("PlayResult: first place with no one above shows no gap line", () => {
  const html = result(you({ place: 1, gapToNext: null, nextName: null }));
  assert.match(html, /You are 1st/);
  assert.doesNotMatch(html, /behind|ahead of/);
});

test("PlayResult: the same score as the neighbour reads level, never 0 ahead or behind", () => {
  for (const place of [1, 2]) {
    const html = result(you({ place, gapToNext: 0, nextName: "Mint" }));
    assert.match(html, /Level with Mint/);
    assert.doesNotMatch(html, /ahead of|behind/);
  }
});

test("ReconnectStrip: ours first, then the teacher, then a pause, else nothing", () => {
  const strip = (status: "live" | "reconnecting", hostConnected: boolean, paused: boolean) =>
    renderToStaticMarkup(h(ReconnectStrip, { status, hostConnected, paused, lang: "en" }));
  assert.match(strip("reconnecting", false, true), /Reconnecting/);
  assert.match(strip("live", false, true), /Waiting for the teacher/);
  assert.match(strip("live", true, true), /The teacher paused the game/);
  assert.equal(strip("live", true, false), "");
});

test("PlayResult: the leader with a player below reads ahead of them (storyboard)", () => {
  // The client half of "You are 1st · 110 ahead of Beam": shown once the
  // server sends the leader the player below.
  const html = result(you({ place: 1, gapToNext: 110, nextName: "Beam" }));
  assert.match(html, /You are 1st/);
  assert.match(html, /110 ahead of Beam/);
  assert.doesNotMatch(html, /behind/);
  const th = renderToStaticMarkup(
    h(PlayResult, {
      state: state({ phase: "board" }),
      you: you({ place: 1, gapToNext: 110, nextName: "บีม" }),
      reveal: null,
      play: noop,
      lang: "th",
    }),
  );
  assert.match(th, /คุณอยู่อันดับที่ 1/);
  assert.match(th, /นำ บีม อยู่ 110 คะแนน/);
});

test("PlayResult: ordinals for 11th, 12th, 13th, 21st and 22nd", () => {
  for (const [place, word] of [
    [11, "11th"],
    [12, "12th"],
    [13, "13th"],
    [21, "21st"],
    [22, "22nd"],
    [103, "103rd"],
  ] as const) {
    assert.match(result(you({ place })), new RegExp(`You are ${word}<`));
  }
});

test("PlaySent: an ok ack that lands while Sending shows Answer sent; typed blanks are listed", () => {
  const html = renderToStaticMarkup(
    h(PlaySent, {
      sent: true,
      sending: true,
      open: false,
      question: question({ type: "FILL_BLANK", blankCount: 2, choices: [] }),
      picked: [],
      blanks: [" น้ำ ", "  "],
      lang: "en",
    }),
  );
  assert.match(html, /Answer sent/);
  assert.doesNotMatch(html, /Sending…/);
  assert.match(html, />น้ำ</);
  // Closed: no "waiting for everyone else".
  assert.doesNotMatch(html, /Waiting for everyone else/);
});

test("PlayWaiting: you're in with the name, and no player count that would go stale", () => {
  const en = renderToStaticMarkup(h(PlayWaiting, { you: you(), onSwitch: () => {}, lang: "en" }));
  assert.match(en, /You&#x27;re in, Nida!/);
  assert.doesNotMatch(en, /player/i);
  const th = renderToStaticMarkup(h(PlayWaiting, { you: you({ name: "ณัฐณิชา" }), onSwitch: () => {}, lang: "th" }));
  assert.match(th, /เข้าร่วมแล้ว ณัฐณิชา!/);
  assert.doesNotMatch(th, /ผู้เล่น/);
});

test("PlayIntro: question n of total and a count that starts at 3", () => {
  const html = renderToStaticMarkup(h(PlayIntro, { state: state({ phase: "intro" }), lang: "en" }));
  assert.match(html, /Question 4 of 12/);
  assert.match(html, /Get ready!/);
  assert.match(html, />3</);
});

test("PlayFinal: own place from the final standings, top three in place order", () => {
  const standing = (playerId: string, place: number, gameScore: number) => ({
    playerId,
    name: `Player ${playerId}`,
    photo: "",
    gameScore,
    place,
    placeChange: 0,
  });
  const html = renderToStaticMarkup(
    h(PlayFinal, {
      you: you({ place: 9 }),
      final: {
        standings: [standing("x", 4, 100), standing("p1", 2, 5000), standing("y", 1, 6000), standing("z", 3, 4000)],
        playedAll: true,
        gradesSaved: true,
      },
      lang: "en",
    }),
  );
  assert.match(html, /You finished 2nd/);
  assert.match(html, /5,000 points/);
  const order = ["Player y", "Player p1", "Player z"].map((n) => html.indexOf(n));
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2]);
  assert.doesNotMatch(html, /Player x/);

  // No final yet (phase final, event not in): falls back to `you`.
  const early = renderToStaticMarkup(h(PlayFinal, { you: you({ place: 9 }), final: null, lang: "th" }));
  assert.match(early, /คุณได้อันดับที่ 9/);
  assert.doesNotMatch(early, /อันดับสูงสุด/);
});

test("PlayQuestion: a FILL_BLANK prompt shows numbered gaps, never the {{id}} markers", () => {
  const html = renderQuestion(
    question({
      type: "FILL_BLANK",
      prompt: "The capital of {{k3f9a}} is {{zz_1}}; {{k3f9a}} is in Asia.",
      choices: [],
      blankCount: 2,
      buttonsOk: false,
    }),
  );
  assert.doesNotMatch(html, /\{\{/);
  assert.doesNotMatch(html, /k3f9a|zz_1/);
  // Numbered in prompt order; a repeated marker keeps its number.
  const gaps = [...html.matchAll(/<span class="text-xs">\((\d)\)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(gaps, ["1", "2", "1"]);
  assert.match(html, /The capital of /);
  assert.match(html, /Blank 1/);
  assert.match(html, /Blank 2/);
});

test("PlayResult: scored zero without answering reads as no answer, not wrong", () => {
  const html = result(
    you({
      answeredCurrent: false,
      last: { questionIndex: 3, correct: false, fraction: 0, gamePoints: 0, basePoints: 0, speedPoints: 0 },
    }),
  );
  assert.match(html, /No answer/);
  assert.doesNotMatch(html, /Not this time/);
  assert.doesNotMatch(html, /lq-shake/);
});

test("PlayChoices meme: faces replace text and pictures, letters and colours stay", () => {
  const q = question({
    choices: [
      { text: "Mercury", imageUrl: "https://x/a.png" },
      { text: "Venus", imageUrl: null },
      { text: "Earth", imageUrl: null },
      { text: "Mars", imageUrl: null },
    ],
  });
  const html = renderToStaticMarkup(
    h(PlayChoices, { question: q, picked: [], onTap: noop, locked: false, lettersOnly: false, meme: true, round: 2, lang: "en" }),
  );
  assert.equal((html.match(/<svg/g) ?? []).length, 4);
  for (const text of ["Mercury", "Venus", "Earth", "Mars"]) assert.ok(!html.includes(text), text);
  assert.ok(!html.includes("a.png"));
  for (const letter of ["A", "B", "C", "D"]) assert.ok(html.includes(`>${letter}<`), letter);
  assert.ok(html.includes('aria-label="Choice A"'), "the label is the letter only");
});

test("PlayChoices without meme still shows the choice text", () => {
  const html = renderToStaticMarkup(
    h(PlayChoices, { question: question(), picked: [], onTap: noop, locked: false, lettersOnly: false, lang: "en" }),
  );
  assert.ok(html.includes("Choice text 0"));
  assert.ok(!html.includes("<svg"));
});

const playTurn = (q: LiveQuestion, meme: LivePlayTurn["meme"] = null): LivePlayTurn => ({
  round: 5,
  question: q,
  openedAt: 0,
  deadlineAt: 20_000,
  serverNow: 0,
  meme,
});

test("PlayQuestion: a Play turn with a meme names who did it and shows faces", () => {
  const q = question();
  const html = renderToStaticMarkup(
    withQuery(h(PlayQuestion, {
      state: state({ phase: "play", question: null, openedAt: null, deadlineAt: null }),
      question: q,
      turn: playTurn(q, { byName: "Mali" }),
      now: 0,
      offset: 0,
      draft: { picked: [], blanks: [], sending: false, failed: false },
      ready: false,
      onTap: noop,
      onBlanks: noop,
      onSend: noop,
      lang: "en",
    })),
  );
  assert.ok(html.includes("Mali sent you meme answers"));
  assert.ok(html.includes("<svg"));
  assert.ok(!html.includes("Choice text 0"));
  assert.ok(html.includes("Which planet is closest to the Sun?"), "the prompt is not hidden");
});

test("PlayQuestion: a Play turn's own clock drives the timer bar", () => {
  const q = question();
  const html = renderToStaticMarkup(
    withQuery(h(PlayQuestion, {
      state: state({ phase: "play", question: null, openedAt: null, deadlineAt: null }),
      question: q,
      turn: playTurn(q),
      now: 10_000,
      offset: 0,
      draft: { picked: [], blanks: [], sending: false, failed: false },
      ready: false,
      onTap: noop,
      onBlanks: noop,
      onSend: noop,
      lang: "en",
    })),
  );
  assert.match(html, /scaleX\(0\.5\)/);
  assert.ok(html.includes("Choice text 0"), "no meme: real texts");
});

test("PlayQuestion: a Play turn always shows the question on the phone", () => {
  const q = question();
  const html = renderToStaticMarkup(
    withQuery(h(PlayQuestion, {
      state: state({
        phase: "play",
        question: null,
        settings: { ...state().settings, style: "PLAY", questionOnPhones: false },
      }),
      question: q,
      turn: playTurn(q),
      now: 0,
      offset: 0,
      draft: { picked: [], blanks: [], sending: false, failed: false },
      ready: false,
      onTap: noop,
      onBlanks: noop,
      onSend: noop,
      lang: "en",
    })),
  );
  assert.doesNotMatch(html, /Read the question on the big screen/);
  assert.ok(html.includes("Which planet is closest to the Sun?"));
});

test("PrankNote: names the prankster, shows the victim and the new score", () => {
  const event = {
    id: "e1",
    kind: "steal" as const,
    by: { playerId: "p2", name: "Mali", photo: "", before: 100, after: 300 },
    to: { playerId: "p1", name: "Nida", photo: "", before: 500, after: 300 },
    amount: 200,
    at: 1,
  };
  const html = renderToStaticMarkup(h(PrankNote, { event, onDone: noop, lang: "en" }));
  assert.ok(html.includes("Mali stole 200 points from you"));
  assert.ok(html.includes("You got pranked!"));
  assert.ok(html.includes(">N<"), "the name initial stands in for a missing picture");
  assert.ok(html.includes("Your points"), "the count starts from the old score (500) and runs down");
  assert.ok(html.includes("OK"));
});

test("PrankNote: a meme shows no points line", () => {
  const event = {
    id: "e2",
    kind: "meme" as const,
    by: { playerId: "p2", name: "Mali", photo: "", before: 100, after: 100 },
    to: { playerId: "p1", name: "Nida", photo: "", before: 500, after: 500 },
    amount: 0,
    at: 1,
  };
  const html = renderToStaticMarkup(h(PrankNote, { event, onDone: noop, lang: "th" }));
  assert.ok(html.includes("Mali"));
  assert.ok(!html.includes("คะแนนของคุณ"));
});

// ---- pranks and meme edges ----

const memeProps = (q: LiveQuestion, meme: LivePlayTurn["meme"]) => ({
  state: state({ phase: "play", question: null }),
  question: q,
  turn: playTurn(q, meme),
  now: 0,
  offset: 0,
  draft: { picked: [], blanks: [], sending: false, failed: false },
  ready: false,
  onTap: noop,
  onBlanks: noop,
  onSend: noop,
  lang: "en" as const,
});

test("PlayQuestion: no meme shows the real choice text and no prank line", () => {
  const q = question();
  const html = renderToStaticMarkup(withQuery(h(PlayQuestion, memeProps(q, null))));
  assert.ok(html.includes("Choice text 0"));
  assert.ok(!html.includes("sent you meme answers"));
  assert.ok(!html.includes("<svg"));
});

test("PlayQuestion: a FILL_BLANK never draws meme faces even if a meme leaks in", () => {
  const q = question({ type: "FILL_BLANK", blankCount: 2, choices: [], buttonsOk: false });
  const html = renderToStaticMarkup(withQuery(h(PlayQuestion, memeProps(q, { byName: "Mali" }))));
  assert.ok(!html.includes("sent you meme answers"));
  assert.ok(!html.includes("<svg"));
});

test("PlayChoices meme: a picture-only choice also loses its picture; MULTIPLE keeps its tick box", () => {
  const q = question({
    type: "MULTIPLE",
    choices: [
      { text: "", imageUrl: "https://x/p1.png" },
      { text: "", imageUrl: "https://x/p2.png" },
    ],
  });
  const html = renderToStaticMarkup(
    h(PlayChoices, { question: q, picked: [0], onTap: noop, locked: false, lettersOnly: false, meme: true, round: 0, lang: "en" }),
  );
  assert.ok(!html.includes("p1.png") && !html.includes("p2.png"));
  assert.equal((html.match(/aria-label="Choice [AB]"/g) ?? []).length, 2);
  assert.ok(html.includes('aria-pressed="true"'));
});

test("PlayChoices meme: with the question off phones it is letters only, no faces", () => {
  const html = renderToStaticMarkup(
    h(PlayChoices, { question: question(), picked: [], onTap: noop, locked: false, lettersOnly: true, meme: true, round: 1, lang: "en" }),
  );
  assert.ok(!html.includes("<svg"));
  assert.ok(html.includes(">A<"));
});

test("PlayChoices meme: faces differ between rounds for the same button", () => {
  const face = (round: number) =>
    renderToStaticMarkup(
      h(PlayChoices, { question: question({ choices: choices(2) }), picked: [], onTap: noop, locked: false, lettersOnly: false, meme: true, round, lang: "en" }),
    );
  assert.notEqual(face(0), face(1));
});

const ev = (kind: "steal" | "swap" | "meme", amount: number, before: number, after: number) => ({
  id: `e-${kind}`,
  kind,
  by: { playerId: "p2", name: "Mali", photo: "", before: 0, after: 0 },
  to: { playerId: "p1", name: "Nida", photo: "", before, after },
  amount,
  at: 1,
});

test("PrankNote: a swap names the prankster and shows a points line", () => {
  const html = renderToStaticMarkup(h(PrankNote, { event: ev("swap", 0, 500, 120), onDone: noop, lang: "en" }));
  assert.ok(html.includes("Mali swapped points with you"));
  assert.ok(html.includes("Your points"));
});

test("PrankNote: a steal from a player with nothing never says '0 points'", () => {
  const html = renderToStaticMarkup(h(PrankNote, { event: ev("steal", 0, 0, 0), onDone: noop, lang: "en" }));
  assert.ok(!html.includes("stole 0"));
  assert.ok(html.includes("Mali"));
});

test("PrankNote: the score has thousands separators, like the place card", () => {
  const html = renderToStaticMarkup(h(PrankNote, { event: ev("swap", 0, 1629, 2113), onDone: noop, lang: "en" }));
  assert.ok(html.includes("1,629"), html);
  assert.ok(!html.includes(">1629<"));
});

test("PrankNote: Thai wording for a steal", () => {
  const html = renderToStaticMarkup(h(PrankNote, { event: ev("steal", 200, 500, 300), onDone: noop, lang: "th" }));
  assert.ok(html.includes("Mali ขโมย 200 คะแนนจากคุณ"));
});
