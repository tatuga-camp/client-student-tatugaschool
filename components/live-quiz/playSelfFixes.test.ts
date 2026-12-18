// Review fixes for the phone's Play loop: the item sheet's confirmation
// closes by itself, the next question never starts while the sheet is open
// (even when the result timer fires as the item card is tapped), a pushed
// `you` older than the phone's own does not step back, and the header's
// buttons are 44 px touch targets.
import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LivePlayResult, LivePlayTurn, LiveYou } from "../../interfaces/LiveQuiz";
import { HeaderIconButton } from "./HeaderIconButton";
import { closeAfterUse, USED_AUTO_CLOSE_MS } from "./playItem";
import { canOpenItem, INITIAL_PLAY_LOOP, playLoop } from "./playLoop";
import { keepNewerYou } from "./playSelfView";

const turn = { round: 2, openedAt: 0, deadlineAt: 20_000, serverNow: 0, meme: null,
  question: { index: 0, type: "SINGLE", prompt: "q", attachment: null, choices: [], blankCount: 0, buttonsOk: true } } as unknown as LivePlayTurn;
const result = { round: 2, correct: true, fraction: 1, gamePoints: 900, basePoints: 500, speedPoints: 400,
  correctChoices: [0], acceptedAnswers: [], itemWon: true } as LivePlayResult;
const atResult = () => {
  let s = playLoop(INITIAL_PLAY_LOOP, { type: "opened", turn });
  s = playLoop(s, { type: "sent" });
  return playLoop(s, { type: "answered", result });
};

function fakeTimers() {
  let now = 0;
  const queue: { id: number; at: number; fn: () => void }[] = [];
  let next = 1;
  return {
    setTimeout: (fn: () => void, ms: number) => {
      queue.push({ id: next, at: now + ms, fn });
      return next++;
    },
    clearTimeout: (id: never) => {
      const i = queue.findIndex((t) => t.id === (id as unknown as number));
      if (i >= 0) queue.splice(i, 1);
    },
    advance(ms: number) {
      now += ms;
      for (const t of [...queue].sort((a, b) => a.at - b.at)) {
        if (t.at > now) continue;
        queue.splice(queue.indexOf(t), 1);
        t.fn();
      }
    },
  };
}

test("item sheet: a use's confirmation closes the sheet by itself after 3 s", () => {
  assert.equal(USED_AUTO_CLOSE_MS, 3000);
  const timers = fakeTimers();
  let closed = 0;
  closeAfterUse({ id: "e1" }, () => closed++, timers);
  timers.advance(2999);
  assert.equal(closed, 0);
  timers.advance(1);
  assert.equal(closed, 1);
});

test("item sheet: no auto-close before a use, and none after Close or a phase change (cleanup)", () => {
  const timers = fakeTimers();
  let closed = 0;
  closeAfterUse(null, () => closed++, timers);
  const stop = closeAfterUse({ id: "e1" }, () => closed++, timers);
  timers.advance(1000);
  stop(); // the sheet closed another way first
  timers.advance(10_000);
  assert.equal(closed, 0);
});

test("loop: a result timer that fires while the sheet is open does not start the next question", () => {
  const s = atResult();
  // The sheet opened as the timer fired: the timer reads it and holds.
  const held = playLoop(s, { type: "next", held: true });
  assert.equal(held, s);
  assert.equal(held.step, "result");
  // Once the sheet is closed the loop goes on.
  assert.equal(playLoop(held, { type: "next", held: false }).step, "loading");
});

test("loop: a card tap that lands after the result left opens no sheet", () => {
  const s = atResult();
  assert.equal(canOpenItem(s), true);
  const moved = playLoop(s, { type: "next" });
  assert.equal(canOpenItem(moved), false);
  assert.equal(canOpenItem(INITIAL_PLAY_LOOP), false);
  assert.equal(canOpenItem(playLoop(INITIAL_PLAY_LOOP, { type: "opened", turn })), false);
});

test("you: a pushed you with a lower round than the phone's own is kept out", () => {
  const you = (round: number, item: boolean, place = 1, playerId = "a") =>
    ({ playerId, name: "A", photo: "", gameScore: 0, place, gapToNext: null, nextName: null,
      last: null, answeredCurrent: false, item, round }) as LiveYou;
  const own = you(3, true);
  assert.equal(keepNewerYou(own, you(2, false, 4)), own, "read before this phone's answer: dropped");
  const same = you(3, true, 2);
  assert.equal(keepNewerYou(own, same), same, "same round: its fresh place is taken");
  const later = you(4, false, 5);
  assert.equal(keepNewerYou(own, later), later);
  assert.equal(keepNewerYou(null, own), own);
  const other = you(1, false, 2, "b");
  assert.equal(keepNewerYou(own, other), other, "another player (a new ticket): taken");
  const classic = { ...own, round: undefined, item: undefined } as LiveYou;
  const classicNext = { ...classic, place: 2 } as LiveYou;
  assert.equal(keepNewerYou(classic, classicNext), classicNext, "Classic has no round: always taken");
});

test("header buttons: 44 x 44 px touch targets that keep the 32 px circle and the header's height", () => {
  const html = renderToStaticMarkup(
    h(HeaderIconButton, { label: "Mute", blue: true, onClick: () => {}, pressed: false, children: "x" }),
  );
  assert.match(html, /<button[^>]*class="[^"]*\bh-11\b[^"]*\bw-11\b/);
  assert.match(html, /<button[^>]*class="[^"]*-my-1\.5/);
  assert.match(html, /<span[^>]*class="[^"]*\bh-8\b[^"]*\bw-8\b[^"]*bg-white\/15/);
  assert.match(html, /aria-label="Mute"/);
  assert.match(html, /aria-pressed="false"/);
  const light = renderToStaticMarkup(h(HeaderIconButton, { label: "Out", blue: false, onClick: () => {}, children: "x" }));
  assert.match(light, /bg-primary-color\/10 text-primary-color/);
});
