import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { LuLoader2 } from "react-icons/lu";
import type { Language } from "../../interfaces";
import type {
  LivePlayAnswer,
  LivePlayAnswerAck,
  LivePlayNextAck,
  LiveState,
  LiveYou,
} from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { readyToSend, toggleChoice } from "./answerDraft";
import { canOpenItem, INITIAL_PLAY_LOOP, msLeft, playLoop, resultWaitMs } from "./playLoop";
import { PlayQuestion } from "./PlayQuestion";
import { NEXT_RETRY_MS, playAnswerFor } from "./playSelfView";
import { PlaySelfHeader } from "./PlaySelfHeader";
import { PlaySelfResult } from "./PlaySelfResult";
import { PlaySent } from "./PlaySent";
import type { PhoneSound } from "./sound/liveSfx";
import { useNow } from "./useNow";

type Draft = { round: number; picked: number[]; blanks: string[] };

const emptyDraft = (round: number): Draft => ({ round, picked: [], blanks: [] });

/**
 * A Play game on the phone (design 6): this player's own questions, one
 * after another at their own pace. Asks the server for the open question,
 * answers it (a time-out at 0), shows the result, then moves on after 2 s
 * (8 s while an item is held) or on "Next question". The item sheet, while
 * open, holds the next question back.
 */
export function PlaySelf({
  state,
  you,
  offset,
  playNext,
  playAnswer,
  timeUp,
  play,
  itemOpen,
  onOpenItem,
  lang,
}: {
  state: LiveState;
  you: LiveYou;
  offset: number;
  playNext: () => Promise<LivePlayNextAck>;
  playAnswer: (a: LivePlayAnswer) => Promise<LivePlayAnswerAck>;
  timeUp: () => Promise<boolean>;
  play: (s: PhoneSound) => void;
  /** The item sheet is open: the next question waits. */
  itemOpen: boolean;
  onOpenItem: () => void;
  lang: Language;
}) {
  const [loop, dispatch] = useReducer(playLoop, INITIAL_PLAY_LOOP);
  // Bumped after a request that was not taken, to try it again.
  const [retry, setRetry] = useState(0);
  const [stored, setDraft] = useState<Draft>(() => emptyDraft(-1));
  const [timedOut, setTimedOut] = useState(false);
  const holdsItem = you.item === true;
  // Read by the result timer when it starts and fires, so a `you` pushed
  // meanwhile (places move with other players' answers) does not restart it,
  // and a sheet opened just as it fires still holds the next question.
  const holdsItemRef = useRef(holdsItem);
  holdsItemRef.current = holdsItem;
  const itemOpenRef = useRef(itemOpen);
  itemOpenRef.current = itemOpen;
  const loopRef = useRef(loop);
  loopRef.current = loop;

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    dispatch({ type: "phase", phase: state.phase });
  }, [state.phase]);

  // Ask for the open question (the same one again after a reload).
  useEffect(() => {
    if (loop.step !== "loading" || itemOpen) return;
    let stale = false;
    playNext().then((ack) => {
      if (stale || !alive.current) return;
      if (ack.ok) dispatch({ type: "opened", turn: ack.turn });
      else dispatch({ type: "refused", reason: ack.reason });
    });
    return () => {
      stale = true;
    };
  }, [loop.step, itemOpen, retry, playNext]);

  // Not taken (rate limit, no connection, timeout): try again shortly.
  useEffect(() => {
    if (loop.error !== "busy") return;
    const id = window.setTimeout(() => setRetry((n) => n + 1), NEXT_RETRY_MS);
    return () => window.clearTimeout(id);
  }, [loop]);

  // The result moves on by itself, unless the item sheet is open (also
  // checked as the timer fires: the sheet may have opened in between).
  useEffect(() => {
    if (loop.step !== "result" || itemOpen) return;
    const id = window.setTimeout(
      () => dispatch({ type: "next", held: itemOpenRef.current }),
      resultWaitMs(holdsItemRef.current),
    );
    return () => window.clearTimeout(id);
  }, [loop.step, itemOpen]);

  const turn = loop.turn;
  const now = useNow(loop.step === "question", 250);
  const left = turn ? msLeft(turn, now, offset) : null;
  const draft = turn && stored.round === turn.round ? stored : emptyDraft(turn?.round ?? -1);

  const send = useCallback(
    (answer: LivePlayAnswer, isTimeout: boolean) => {
      dispatch({ type: "sent" });
      setTimedOut(isTimeout);
      if (!isTimeout) play("tap");
      playAnswer(answer).then((ack) => {
        if (!alive.current) return;
        if (!ack.ok) {
          dispatch({ type: "refused", reason: ack.reason });
          return;
        }
        const scored = ack.result.fraction > 0;
        if (scored || !isTimeout) play(scored ? "right" : "wrong");
        dispatch({ type: "answered", result: ack.result });
      });
    },
    [playAnswer, play],
  );

  // Time is up on this phone: send a time-out once per round (again only
  // after a retry tick, if the first was not taken).
  const timeoutSent = useRef<string | null>(null);
  useEffect(() => {
    if (loop.step !== "question" || !turn || left === null || left > 0) return;
    const key = `${turn.round}:${retry}`;
    if (timeoutSent.current === key) return;
    timeoutSent.current = key;
    send({ round: turn.round, timeout: true }, true);
  }, [loop.step, turn, left, retry, send]);

  let body;
  if (loop.step === "over") {
    body = <Centered text={t.playOver(lang)} />;
  } else if (loop.step === "loading" || !turn) {
    body =
      loop.error === "busy" ? (
        <Centered text={t.playRetrying(lang)} spinner />
      ) : (
        <Centered text={t.playLoading(lang)} spinner />
      );
  } else if (loop.step === "result" && loop.result) {
    body = (
      <PlaySelfResult
        result={loop.result}
        timedOut={timedOut}
        question={turn.question}
        you={you}
        onOpenItem={() => {
          // A tap that lands as the result leaves (the timer fired) opens nothing.
          if (canOpenItem(loopRef.current)) onOpenItem();
        }}
        onNext={() => dispatch({ type: "next", held: itemOpenRef.current })}
        lang={lang}
      />
    );
  } else if ((loop.step === "question" && left === 0) || (loop.step === "sending" && timedOut)) {
    // Time ran out on this phone: the time-out is on its way.
    body = (
      <PlaySent
        sent={false}
        open={false}
        question={turn.question}
        picked={draft.picked}
        blanks={draft.blanks}
        lang={lang}
      />
    );
  } else {
    const q = turn.question;
    const sending = loop.step === "sending";
    body = (
      <PlayQuestion
        key={turn.round}
        state={state}
        question={q}
        turn={turn}
        now={now}
        offset={offset}
        draft={{
          picked: draft.picked,
          blanks: draft.blanks,
          sending,
          failed: loop.error === "busy",
        }}
        ready={readyToSend(q, draft.picked, draft.blanks)}
        onTap={(index) => {
          if (q.type === "FILL_BLANK" || sending) return;
          const picked = toggleChoice(q.type, draft.picked, index);
          setDraft({ ...draft, picked });
          if (q.type === "SINGLE") send(playAnswerFor(turn, picked, []), false);
          else play("tap");
        }}
        onBlanks={(blanks) => setDraft({ ...draft, blanks })}
        onSend={() => {
          if (sending || !readyToSend(q, draft.picked, draft.blanks)) return;
          send(playAnswerFor(turn, draft.picked, draft.blanks), false);
        }}
        lang={lang}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <PlaySelfHeader
        settings={state.settings}
        endsAt={state.endsAt}
        offset={offset}
        you={you}
        timeUp={timeUp}
        lang={lang}
      />
      {body}
    </div>
  );
}

function Centered({ text, spinner = false }: { text: string; spinner?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center text-white">
      {spinner && <LuLoader2 aria-hidden className="text-4xl motion-safe:animate-spin" />}
      <p role="status" className="text-base font-bold">
        {text}
      </p>
    </div>
  );
}
