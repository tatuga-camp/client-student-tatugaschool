import { useCallback, useEffect, useRef, useState } from "react";
import { LuShield } from "react-icons/lu";
import { quizLiveLanguage as t } from "../../data/languages";
import type { Language } from "../../interfaces";
import type {
  LiveItemAck,
  LiveItemEvent,
  LiveItemKind,
  LiveItemUse,
  LiveTarget,
} from "../../interfaces/LiveQuiz";
import { Sheet } from "../app/Sheet";
import { LiveAvatar } from "./LiveAvatar";
import { ITEM_STYLE } from "./itemStyle";
import {
  canTarget,
  closeAfterUse,
  createLatest,
  ITEM_KINDS,
  refusalText,
  scoreChange,
  SHEET_BUTTON_CLASS,
  sheetHolding,
  shouldCloseSheet,
  usedText,
} from "./playItem";

const KIND_NAME: Record<LiveItemKind, (l: Language) => string> = {
  meme: t.itemMeme,
  swap: t.itemSwap,
  steal: t.itemSteal,
};
const KIND_HINT: Record<LiveItemKind, (l: Language) => string> = {
  meme: t.itemMemeHint,
  swap: t.itemSwapHint,
  steal: t.itemStealHint,
};

/**
 * Bottom sheet for using the held item: pick a kind, pick a classmate, send.
 * A refused use shows a short reason and reloads the targets; a good one
 * shows the numbers of the event.
 */
export function PlayItemSheet({
  open,
  onClose,
  phase,
  holds,
  loadTargets,
  useItem,
  onUsed,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  /** Game phase; the sheet closes itself outside play. */
  phase: string | null;
  /** The player holds an item (`you.item`). */
  holds: boolean;
  loadTargets: () => Promise<LiveTarget[] | null>;
  useItem: (use: LiveItemUse) => Promise<LiveItemAck>;
  /** A use went through (plays the sound). */
  onUsed: (event: LiveItemEvent) => void;
  lang: Language;
}) {
  const [kind, setKind] = useState<LiveItemKind | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [targets, setTargets] = useState<LiveTarget[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<LiveItemEvent | null>(null);

  const latest = useRef(createLatest());

  const reload = useCallback(async () => {
    const id = latest.current.next();
    setLoading(true);
    const list = await loadTargets();
    if (!latest.current.isCurrent(id)) return; // a newer load owns the state
    setLoading(false);
    setFailed(list === null);
    setTargets(list);
    // A target that is gone or now shielded is dropped from the choice.
    setTargetId((id) => (id && list?.some((x) => x.playerId === id && canTarget(x)) ? id : null));
  }, [loadTargets]);

  useEffect(() => {
    if (!open) return;
    setKind(null);
    setTargetId(null);
    setTargets(null);
    setFailed(false);
    setMessage(null);
    setDone(null);
    setSending(false);
    void reload();
  }, [open, reload]);

  // `sending` holds the sheet open too: the fresh `you` (item: false) can
  // reach the phone before the use's ack, and the confirmation must still show.
  useEffect(() => {
    if (open && shouldCloseSheet(phase, holds, sheetHolding(sending, done))) onClose();
  }, [open, phase, holds, sending, done, onClose]);

  // The confirmation closes by itself after a moment; Close still works.
  // onClose is read through a ref: a parent re-render must not restart it.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    return closeAfterUse(done, () => onCloseRef.current());
  }, [open, done]);

  const send = async () => {
    if (!kind || !targetId || sending || !holds) return;
    setSending(true);
    setMessage(null);
    const ack = await useItem({ kind, targetId });
    if (ack.ok) {
      // Set together (one batched render), so the sheet never sees
      // sending=false with done unset while the offer is already gone.
      setDone(ack.event);
      setSending(false);
      onUsed(ack.event);
      return;
    }
    setSending(false);
    setMessage(refusalText(ack.reason, lang));
    if (ack.reason === "none" || ack.reason === "phase") return;
    void reload();
  };

  const style = kind ? ITEM_STYLE[kind] : null;
  const ready = !!kind && !!targetId && !sending && holds;

  return (
    <Sheet open={open} onClose={onClose} ariaLabel={t.itemSheetTitle(lang)}>
      <div className="flex max-h-[70dvh] flex-col gap-3 pb-2 font-Anuphan text-icon-color">
        <h2 className="pr-8 text-lg font-extrabold">{t.itemSheetTitle(lang)}</h2>
        {done ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center" role="status">
            <span
              className="flex h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: ITEM_STYLE[done.kind].bg, color: ITEM_STYLE[done.kind].color }}
            >
              {(() => {
                const I = ITEM_STYLE[done.kind].Icon;
                return <I aria-hidden className="text-3xl" />;
              })()}
            </span>
            <p className="break-words text-base font-bold">{usedText(done, lang)}</p>
            {scoreChange(done) && (
              <p className="text-sm tabular-nums text-icon-color/70">{scoreChange(done)}</p>
            )}
            <button type="button" onClick={onClose} className={SHEET_BUTTON_CLASS}>
              {t.itemClose(lang)}
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {ITEM_KINDS.map((k) => {
                const s = ITEM_STYLE[k];
                const chosen = kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={!holds || sending}
                    aria-pressed={chosen}
                    onClick={() => setKind(k)}
                    style={{
                      backgroundColor: s.bg,
                      borderColor: chosen ? s.color : "transparent",
                    }}
                    className="flex min-h-[44px] items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left disabled:opacity-40"
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-white"
                      style={{ backgroundColor: s.color }}
                    >
                      <s.Icon aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <b className="block text-sm">{KIND_NAME[k](lang)}</b>
                      <span className="block text-xs text-icon-color/70">
                        {KIND_HINT[k](lang)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <b className="text-sm">{t.itemUseOn(lang)}</b>
            <div className="min-h-[96px] flex-1 overflow-y-auto overscroll-contain rounded-2xl border-2 border-[#e3e8f0] p-1">
              {loading && !targets ? (
                <p className="p-3 text-center text-sm text-icon-color/70">{t.connecting(lang)}</p>
              ) : failed ? (
                <p role="alert" className="p-3 text-center text-sm font-bold text-error-color">
                  {t.itemTargetsFailed(lang)}
                </p>
              ) : targets && targets.length === 0 ? (
                <p className="p-3 text-center text-sm text-icon-color/70">{t.itemNoTargets(lang)}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {targets?.map((p) => {
                    const ok = canTarget(p);
                    const chosen = targetId === p.playerId;
                    return (
                      <li key={p.playerId}>
                        <button
                          type="button"
                          disabled={!ok || sending}
                          aria-pressed={chosen}
                          onClick={() => setTargetId(p.playerId)}
                          style={chosen && style ? { borderColor: style.color } : undefined}
                          className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl border-2 px-2 py-1 text-left ${
                            chosen ? "bg-primary-color/5" : "border-transparent"
                          } ${ok ? "" : "opacity-50"}`}
                        >
                          <LiveAvatar photo={p.photo} name={p.name} id={p.playerId} size={36} />
                          <span className="min-w-0 flex-1">
                            <b className="block truncate text-sm">{p.name}</b>
                            <span className="block text-xs text-icon-color/70">
                              {t.itemPlace(lang, p.place)}
                            </span>
                          </span>
                          {!ok && (
                            <span className="flex shrink-0 items-center gap-1 text-xs text-icon-color/70">
                              <LuShield aria-hidden /> {t.itemShielded(lang)}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {message && (
              <p role="alert" className="text-center text-sm font-bold text-error-color">
                {message}
              </p>
            )}
            <button
              type="button"
              onClick={send}
              disabled={!ready}
              style={ready && style ? { backgroundColor: style.color, boxShadow: "0 4px 0 rgba(0,0,0,0.25)" } : undefined}
              className={`${SHEET_BUTTON_CLASS} disabled:opacity-50`}
            >
              {sending
                ? t.itemSending(lang)
                : kind
                  ? t.itemUseKind(lang, kind)
                  : t.itemPickKind(lang)}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
