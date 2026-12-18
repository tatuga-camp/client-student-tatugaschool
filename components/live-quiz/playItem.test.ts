import test from "node:test";
import assert from "node:assert/strict";
import {
  canPick,
  canTarget,
  createLatest,
  sheetHolding,
  shouldCloseSheet,
  refusalText,
  usedText,
  scoreChange,
  formatPoints,
  ITEM_KINDS,
  SHEET_BUTTON_CLASS,
} from "./playItem";
import type { LiveItemEvent, LiveTarget } from "../../interfaces/LiveQuiz";
import { LuArrowLeftRight, LuHand, LuSmile } from "react-icons/lu";
import { ITEM_STYLE } from "./itemStyle";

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

test("usedText: swap names the victim once, without the numbers (scoreChange shows them), meme names the victim", () => {
  const swapEvent = event({
    kind: "swap",
    amount: 0,
    by: { playerId: "p1", name: "Ann", photo: "", before: 1629, after: 2113 },
  });
  for (const lang of ["en", "th"] as const) {
    const swap = usedText(swapEvent, lang);
    assert.match(swap, /Mali/);
    assert.ok(!/1,?629|2,?113|→/.test(swap), swap);
  }
  assert.equal(usedText(swapEvent, "en"), "You swapped points with Mali");
  const meme = usedText(event({ kind: "meme", amount: 0 }), "en");
  assert.match(meme, /meme/i);
  assert.match(meme, /Mali/);
});

test("scoreChange: the user's own score before → after with thousands separators, once; none for a meme", () => {
  const swap = event({
    kind: "swap",
    amount: 0,
    by: { playerId: "p1", name: "Ann", photo: "", before: 1629, after: 2113 },
  });
  assert.equal(scoreChange(swap), "1,629 → 2,113");
  assert.equal(scoreChange(event({ by: { playerId: "p1", name: "Ann", photo: "", before: 1913, after: 2113 } })), "1,913 → 2,113");
  assert.equal(scoreChange(event({ kind: "meme", amount: 0 })), null);
});

test("formatPoints matches the place card's number format", () => {
  assert.equal(formatPoints(1629), (1629).toLocaleString());
  assert.equal(formatPoints(1629), "1,629");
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

test("shouldCloseSheet keeps the sheet open when `you` (item gone) lands before the use's ack", () => {
  // The sheet passes holding = sending || done. The server clears the item
  // and sends a fresh `you` inside the use handler, so the phone sees the
  // offer go null while the use is still in flight, then the ack.
  const offer = { usable: true, memeOk: true } as never;
  const ev = event();
  const hold = (sending: boolean, done: boolean) => sheetHolding(sending, done ? ev : null);
  // 1. picking: offer usable, nothing sent
  assert.equal(shouldCloseSheet("reveal", offer, hold(false, false)), false);
  // 2. tapped send: still holding the offer
  assert.equal(shouldCloseSheet("reveal", offer, hold(true, false)), false);
  // 3. `you` arrives first: item null, ack not back yet -> must stay open
  assert.equal(shouldCloseSheet("reveal", null, hold(true, false)), false);
  // 4. ack arrives: done set, sending cleared -> confirmation shows
  assert.equal(shouldCloseSheet("reveal", null, hold(false, true)), false);
  // the game moving on still closes it, even mid-send
  assert.equal(shouldCloseSheet("open", null, hold(true, false)), true);
  // a refused use with the item gone closes it
  assert.equal(shouldCloseSheet("reveal", null, hold(false, false)), true);
});

test("createLatest only treats the newest request as current", () => {
  const l = createLatest();
  const a = l.next();
  const b = l.next();
  assert.equal(l.isCurrent(a), false);
  assert.equal(l.isCurrent(b), true);
});

test("sheet buttons keep a 44px+ touch target inside the flex column", () => {
  const cls = SHEET_BUTTON_CLASS.split(/\s+/);
  // .chunky-btn alone is 42px, and the 70dvh flex column shrinks it further
  // on a 360x640 phone unless it opts out of shrinking.
  assert.ok(cls.includes("chunky-btn"));
  assert.ok(cls.includes("h-12"), "h-12 = 48px, over the 44px target");
  assert.ok(cls.includes("shrink-0"), "flex must not squeeze the button");
});

test("item icons are the same Lucide glyphs the teacher's screen uses", () => {
  assert.equal(ITEM_STYLE.meme.Icon, LuSmile);
  assert.equal(ITEM_STYLE.swap.Icon, LuArrowLeftRight);
  assert.equal(ITEM_STYLE.steal.Icon, LuHand);
});
