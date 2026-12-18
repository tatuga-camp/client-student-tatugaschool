// Pure helpers for the Play style's item sheet: which kinds and targets can
// be chosen, and the short lines a refusal or a use shows. No React imports.
import type { Language } from "../../interfaces";
import type {
  LiveItemAck,
  LiveItemEvent,
  LiveItemKind,
  LiveItemOffer,
  LiveTarget,
} from "../../interfaces/LiveQuiz";

/** Points as the rest of the result screen prints them (the place card's
 *  `t.points`): with thousands separators, "1,629". */
export function formatPoints(n: number): string {
  return n.toLocaleString();
}

export const ITEM_KINDS: readonly LiveItemKind[] = ["meme", "swap", "steal"];

/** The sheet's send and Close buttons. `.chunky-btn` is only 42px, and the
 *  sheet is a 70dvh flex column that squeezes it on a small phone, so it is
 *  made 48px tall and told not to shrink (44px touch-target rule). */
export const SHEET_BUTTON_CLASS = "chunky-btn h-12 w-full shrink-0";

type Refusal = Extract<LiveItemAck, { ok: false }>["reason"];

/** A kind can be chosen now; meme only when the next question can take it. */
export function canPick(kind: LiveItemKind, offer: LiveItemOffer): boolean {
  if (!offer.usable) return false;
  return kind === "meme" ? offer.memeOk : true;
}

/** A shielded player was already hit in this pause. */
export function canTarget(t: LiveTarget): boolean {
  return !t.shielded;
}

export function refusalText(reason: Refusal, lang: Language): string {
  const th = lang === "th";
  switch (reason) {
    case "none":
      return th ? "คุณไม่มีไอเทมแล้ว" : "You have no item left";
    case "phase":
      return th ? "ตอนนี้ใช้ไอเทมไม่ได้" : "You can't use an item right now";
    case "target":
      return th ? "เลือกเพื่อนคนนี้ไม่ได้" : "You can't pick this player";
    case "shielded":
      return th ? "เพื่อนคนนี้ถูกแกล้งไปแล้วในรอบนี้" : "This player was already hit this round";
    case "kind":
      return th ? "ไอเทมนี้ใช้ไม่ได้ตอนนี้" : "That item can't be used now";
    case "busy":
      return th ? "ส่งไม่สำเร็จ ลองอีกครั้ง" : "Couldn't send, try again";
  }
}

/** What the user did, from their own side, with the numbers of the event. */
export function usedText(event: LiveItemEvent, lang: Language): string {
  const th = lang === "th";
  const name = event.to.name;
  switch (event.kind) {
    case "steal":
      if (event.amount <= 0) {
        return th
          ? `${name} ไม่มีคะแนนให้ขโมย`
          : `${name} had nothing to steal`;
      }
      return th
        ? `คุณขโมย ${formatPoints(event.amount)} คะแนนจาก ${name}`
        : `You stole ${formatPoints(event.amount)} points from ${name}`;
    case "swap":
      // The numbers are on the line below (scoreChange), as for a steal.
      return th ? `คุณสลับคะแนนกับ ${name}` : `You swapped points with ${name}`;
    case "meme":
      return th
        ? `คุณส่งคำตอบมีมให้ ${name}`
        : `You sent meme answers to ${name}`;
  }
}

/** The user's own score before → after, for the line under usedText; null
 *  for a meme, which moves no points. */
export function scoreChange(event: LiveItemEvent): string | null {
  if (event.kind === "meme") return null;
  return `${formatPoints(event.by.before)} → ${formatPoints(event.by.after)}`;
}

/**
 * The item sheet closes by itself when the game moves on (phase is not
 * reveal/board) or the offer is gone or unusable.
 *
 * `holding` is true while a use is in flight or its success view shows. The
 * server clears the item and sends a fresh `you` (item: null) before the use's
 * ack arrives, so the offer goes away while the use is still being sent; the
 * sheet must stay open for the ack and its confirmation. A phase change still
 * closes it.
 */
export function shouldCloseSheet(
  phase: string | null,
  offer: LiveItemOffer | null,
  holding: boolean,
): boolean {
  if (phase !== "reveal" && phase !== "board") return true;
  if (holding) return false;
  return !offer || !offer.usable;
}

/** The sheet holds itself open while a use is in flight or its result shows. */
export function sheetHolding(sending: boolean, done: unknown): boolean {
  return sending || !!done;
}

/** Counter that tells a late reply from the latest request. */
export function createLatest() {
  let n = 0;
  return {
    next: () => ++n,
    isCurrent: (id: number) => id === n,
  };
}
