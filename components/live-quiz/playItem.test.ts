import test from "node:test";
import assert from "node:assert/strict";
import {
  canPick,
  canTarget,
  createLatest,
  shouldCloseSheet,
  refusalText,
  usedText,
  ITEM_KINDS,
} from "./playItem";
import type { LiveItemEvent, LiveTarget } from "../../interfaces/LiveQuiz";

const target = (over: Partial<LiveTarget> = {}): LiveTarget => ({
  playerId: "p2",
  name: "Mali",
  photo: "",
  place: 2,
  gameScore: 500,
  shielded: false,
  ...over,
});

const event = (over: Partial<LiveItemEvent> = {}): LiveItemEvent => ({
  id: "e1",
  kind: "steal",
  by: { playerId: "p1", name: "Ann", photo: "", before: 100, after: 300 },
  to: { playerId: "p2", name: "Mali", photo: "", before: 500, after: 300 },
  amount: 200,
  questionIndex: 2,
  at: 1,
  ...over,
});

test("the three kinds are listed in a fixed order", () => {
  assert.deepEqual([...ITEM_KINDS], ["meme", "swap", "steal"]);
});

test("canPick: steal and swap always, meme only when memeOk", () => {
  assert.equal(canPick("steal", { usable: true, memeOk: false }), true);
  assert.equal(canPick("swap", { usable: true, memeOk: false }), true);
  assert.equal(canPick("meme", { usable: true, memeOk: false }), false);
  assert.equal(canPick("meme", { usable: true, memeOk: true }), true);
});

test("canPick: nothing can be picked when the item is not usable now", () => {
  assert.equal(canPick("steal", { usable: false, memeOk: true }), false);
  assert.equal(canPick("meme", { usable: false, memeOk: true }), false);
});

test("canTarget: a shielded player cannot be picked", () => {
  assert.equal(canTarget(target()), true);
  assert.equal(canTarget(target({ shielded: true })), false);
});

test("refusalText: every reason has a distinct English and Thai line", () => {
  const reasons = ["none", "phase", "target", "shielded", "kind", "busy"] as const;
  for (const lang of ["en", "th"] as const) {
    const lines = reasons.map((r) => refusalText(r, lang));
    for (const l of lines) assert.ok(l.length > 0);
    assert.equal(new Set(lines).size, reasons.length);
  }
  assert.match(refusalText("shielded", "en"), /already/i);
});

test("usedText: steal names the amount and the victim", () => {
  assert.equal(usedText(event(), "en"), "You stole 200 points from Mali");
  assert.match(usedText(event(), "th"), /Mali/);
  assert.match(usedText(event(), "th"), /200/);
});

test("usedText: a steal that found nothing says so", () => {
  assert.match(usedText(event({ amount: 0 }), "en"), /nothing|0/i);
});

test("usedText: swap shows both numbers, meme names the victim", () => {
  const swap = usedText(
    event({
      kind: "swap",
      amount: 0,
      by: { playerId: "p1", name: "Ann", photo: "", before: 100, after: 500 },
    }),
    "en",
  );
  assert.match(swap, /Mali/);
  assert.match(swap, /100/);
  assert.match(swap, /500/);
  const meme = usedText(event({ kind: "meme", amount: 0 }), "en");
  assert.match(meme, /meme/i);
  assert.match(meme, /Mali/);
});

test("shouldCloseSheet closes when the game moves on or the item is gone", () => {
  const offer = { usable: true, memeOk: true } as never;
  const spent = { usable: false, memeOk: false } as never;
  assert.equal(shouldCloseSheet("reveal", offer, false), false);
  assert.equal(shouldCloseSheet("board", offer, false), false);
  assert.equal(shouldCloseSheet("intro", offer, false), true);
  assert.equal(shouldCloseSheet("open", offer, false), true);
  assert.equal(shouldCloseSheet(null, offer, false), true);
  assert.equal(shouldCloseSheet("reveal", null, false), true);
  assert.equal(shouldCloseSheet("reveal", spent, false), true);
  // the success view outlives the spent item, but not a phase change
  assert.equal(shouldCloseSheet("reveal", null, true), false);
  assert.equal(shouldCloseSheet("open", null, true), true);
});

test("createLatest only treats the newest request as current", () => {
  const l = createLatest();
  const a = l.next();
  const b = l.next();
  assert.equal(l.isCurrent(a), false);
  assert.equal(l.isCurrent(b), true);
});
