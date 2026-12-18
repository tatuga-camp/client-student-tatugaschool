// Keep the react-query barrel first: it loads services/auth before
// services/apiService (see pages/live/[key].tsx).
import { useGetLanguage } from "../../react-query";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LuLogOut, LuVolume2, LuVolumeX } from "react-icons/lu";
import LoadingSpinner from "../common/LoadingSpinner";
import { quizLiveLanguage as t } from "../../data/languages";
import type { Language } from "../../interfaces";
import type { LiveState } from "../../interfaces/LiveQuiz";
import {
  ackOutcome,
  answerFor,
  gameNeverPlayed,
  readyToSend,
  secondsLeft,
  timeRanOut,
  toggleChoice,
} from "./answerDraft";
import { PlayFinal } from "./PlayFinal";
import { PlayItemSheet } from "./PlayItemSheet";
import { PrankNote } from "./PrankNote";
import { PlayIntro } from "./PlayIntro";
import { PlayQuestion } from "./PlayQuestion";
import { PlayResult } from "./PlayResult";
import { PlaySelf } from "./PlaySelf";
import { playNeverPlayed } from "./playSelfView";
import { PlaySent } from "./PlaySent";
import { PlayWaiting } from "./PlayWaiting";
import { PlayWatch } from "./PlayWatch";
import { ReconnectStrip } from "./ReconnectStrip";
import { SwitchStudentSheet } from "./SwitchStudentSheet";
import { usePhoneSound } from "./sound/usePhoneSound";
import { useLiveQuizPlayer } from "./useLiveQuizPlayer";
import { useNow } from "./useNow";
import { useWakeLock } from "./useWakeLock";

/** What this phone has picked or typed for one question, and how sending went. */
type Draft = {
  question: number;
  picked: number[];
  blanks: string[];
  /**
   * late: the server said too late, or the question moved on first.
   * failed: refused as malformed, or no acknowledgement came while the
   * question is still open (Send is offered again).
   */
  outcome: "idle" | "sending" | "sent" | "late" | "failed";
};

const emptyDraft = (question: number): Draft => ({
  question,
  picked: [],
  blanks: [],
  outcome: "idle",
});

// Phases drawn on the blue question background (play: the Play loop).
const BLUE_PHASES = new Set<LiveState["phase"]>(["intro", "watch", "open", "closed", "play"]);

function Header({
  state,
  plain,
  blue,
  seconds,
  muted,
  onMute,
  onSwitch,
  lang,
}: {
  state: LiveState | null;
  /** The game is over for this phone: title only. */
  plain: boolean;
  blue: boolean;
  seconds: number | null;
  muted: boolean;
  onMute: (muted: boolean) => void;
  onSwitch: () => void;
  lang: Language;
}) {
  const inQuestion =
    !plain &&
    state !== null &&
    state.questionIndex >= 0 &&
    state.phase !== "lobby" &&
    state.phase !== "final" &&
    state.phase !== "ended";
  const pill = blue
    ? "border border-white/25 bg-white/15 text-white"
    : "bg-primary-color/10 text-primary-color";
  return (
    // Sticky, so the seconds stay in sight while a long list of choices
    // scrolls. Its own background matches the page behind it.
    <div
      className={`sticky top-0 z-10 flex items-center justify-between gap-2 px-4 pb-2 pt-3 ${
        blue ? "bg-primary-color-focus text-white" : "bg-background-color"
      }`}
    >
      {inQuestion ? (
        <b className="text-base tabular-nums">
          {t.questionShort(lang, state.questionIndex + 1, state.questionCount)}
        </b>
      ) : (
        <b className="min-w-0 truncate text-base">{state?.title || t.pageTitle(lang)}</b>
      )}
      {inQuestion && state.phase === "open" && seconds !== null ? (
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${pill} ${
            seconds <= 3 ? "lq-pulse" : ""
          }`}
        >
          {t.secondsLeft(lang, seconds)}
        </span>
      ) : inQuestion && state.phase === "watch" ? (
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${pill}`}>
          {t.watchTag(lang)}
        </span>
      ) : !inQuestion ? (
        <span className="shrink-0 rounded-md bg-primary-color/10 px-1.5 py-0.5 text-[11px] font-bold text-primary-color">
          {t.liveTag(lang)}
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => onMute(!muted)}
        aria-label={muted ? t.unmuteSound(lang) : t.muteSound(lang)}
        aria-pressed={muted}
        className={`ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg ${
          blue ? "bg-white/15 text-white" : "bg-primary-color/10 text-primary-color"
        }`}
      >
        {muted ? <LuVolumeX aria-hidden /> : <LuVolume2 aria-hidden />}
      </button>
      <button
        type="button"
        onClick={onSwitch}
        aria-label={t.signOut(lang)}
        title={t.signOut(lang)}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg ${
          blue ? "bg-white/15 text-white" : "bg-primary-color/10 text-primary-color"
        }`}
      >
        <LuLogOut aria-hidden />
      </button>
    </div>
  );
}

/**
 * The game once joined: one screen per phase, driven by the teacher's
 * screen through `state`. Keeps the phone awake while it plays.
 */
export function LivePlay({
  ticket,
  fromStorage,
  onDropTicket,
  onKicked,
  onSignOut,
}: {
  ticket: string;
  /** Read back from sessionStorage, not issued in this visit. */
  fromStorage: boolean;
  /** Forget the ticket and go back to joining. */
  onDropTicket: () => void;
  onKicked: () => void;
  /** Sign this phone out and go back to choosing who plays. */
  onSignOut: () => void;
}) {
  const lang = useGetLanguage().data ?? "en";
  const player = useLiveQuizPlayer(ticket);
  const {
    status, state, you, reveal, final, offset, answer, retry, leave, droppedBeforeState,
    loadTargets, useItem, itemEvent, playNext, playAnswer, timeUp,
  } = player;
  const refused = status === "gone" && !state;
  const over = status === "kicked" || status === "gone";
  useWakeLock(!over);

  const [switching, setSwitching] = useState<"no" | "asking" | "leaving">("no");
  const askSwitch = () => setSwitching("asking");
  const signOut = async () => {
    setSwitching("leaving");
    await leave();
    onSignOut();
  };

  // Phone sounds. A signed-in student joins without tapping, so touches on
  // the play screen unlock the audio (iPhone needs it). Only the end of a
  // touch counts as a user activation on iPhone (pointerdown does not), and
  // the listeners stay until the audio is really running.
  const sound = usePhoneSound();
  const { play, unlock, running, muted, setMuted } = sound;
  useEffect(() => {
    const opts = { capture: true } as const;
    const events = ["pointerup", "touchend", "click", "keydown"] as const;
    const stop = () => {
      for (const e of events) document.removeEventListener(e, onGesture, opts);
    };
    function onGesture() {
      if (running()) {
        stop();
        return;
      }
      unlock();
      if (running()) stop();
    }
    for (const e of events) document.addEventListener(e, onGesture, opts);
    return stop;
  }, [unlock, running]);

  // A stored ticket the server no longer takes (the game ended in another
  // visit): drop it and go back to joining. A stored ticket the server drops
  // before sending any state is given up at once, not after the three
  // paced retries (about 6 s of "Connecting…"). A ticket issued in this visit
  // that is refused waits for a Retry tap instead, so a socket that keeps
  // refusing can never loop join -> refuse -> join on its own.
  useEffect(() => {
    if (fromStorage && (refused || droppedBeforeState)) onDropTicket();
  }, [refused, droppedBeforeState, fromStorage, onDropTicket]);

  useEffect(() => {
    if (status === "kicked") onKicked();
  }, [status, onKicked]);

  // Play style: the item sheet, and one sound when an item is won (not for
  // an item already held when this screen loaded).
  const [itemOpen, setItemOpen] = useState(false);
  const hadItem = useRef<boolean | null>(null);
  const holdsItem = !!you?.item;
  useEffect(() => {
    if (!you) return;
    if (hadItem.current === false && holdsItem) play("item");
    hadItem.current = holdsItem;
  }, [you, holdsItem, play]);

  // Got pranked: a note for each event that names this player as the victim,
  // with one sound. Dismissed ids are remembered so a note does not return.
  const [noteGone, setNoteGone] = useState<string | null>(null);
  const prankedBy =
    itemEvent && you && itemEvent.to.playerId === you.playerId ? itemEvent : null;
  const prankedId = prankedBy?.id ?? null;
  const heardPrank = useRef<string | null>(null);
  useEffect(() => {
    if (prankedId === null || heardPrank.current === prankedId) return;
    heardPrank.current = prankedId;
    play("pranked");
  }, [prankedId, play]);
  const dismissNote = useCallback(() => setNoteGone(prankedId), [prankedId]);

  const phase = state?.phase ?? null;
  const questionIndex = state?.questionIndex ?? -1;
  // A Play game: questionIndex stays -1, each phone runs its own questions.
  const isPlay = state?.settings.style === "PLAY";

  // The first state this screen saw. A reload during a reveal shows the
  // result again without playing its sound a second time.
  const firstSeen = useRef<{ phase: LiveState["phase"]; questionIndex: number } | null>(null);
  if (state && !firstSeen.current) {
    firstSeen.current = { phase: state.phase, questionIndex: state.questionIndex };
  }
  const resultHeardBefore =
    firstSeen.current !== null &&
    firstSeen.current.questionIndex === questionIndex &&
    (firstSeen.current.phase === "reveal" || firstSeen.current.phase === "board");
  const now = useNow(phase === "open", 250);
  const seconds = state ? secondsLeft(state.deadlineAt, now, offset) : null;

  // The yellow band sweeps across when the phase changes (not on first
  // load). No sound here: phones play only their own tap and result sounds
  // (design 13), so the class does not beep together as a question opens.
  const prevPhase = useRef<LiveState["phase"] | null>(null);
  const [wipe, setWipe] = useState(0);
  useEffect(() => {
    const before = prevPhase.current;
    prevPhase.current = phase;
    if (before === null || phase === null || before === phase) return;
    setWipe((n) => n + 1);
  }, [phase]);

  // The latest state, for an acknowledgement that lands after a re-render.
  const latest = useRef(state);
  latest.current = state;

  const [stored, setDraft] = useState<Draft>(() => emptyDraft(-1));
  const draft = stored.question === questionIndex ? stored : emptyDraft(questionIndex);

  const send = useCallback(
    (picked: number[], blanks: string[]) => {
      const q = state?.question;
      if (!q || state?.phase !== "open" || !readyToSend(q, picked, blanks)) return;
      const index = state.questionIndex;
      play("tap");
      setDraft({ question: index, picked, blanks, outcome: "sending" });
      answer(answerFor(q, picked, blanks)).then((ack) => {
        setDraft((d) => {
          if (d.question !== index) return d;
          const now = latest.current;
          const stillOpen = now?.phase === "open" && now.questionIndex === index;
          return { ...d, outcome: ackOutcome(ack, stillOpen) };
        });
      });
    },
    [state, answer, play],
  );

  const blue = phase !== null && BLUE_PHASES.has(phase) && !over;

  let body: ReactNode;
  if (status === "kicked") {
    body = <Message text={t.kicked(lang)} />;
  } else if (refused && !fromStorage) {
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
        <p role="alert" className="text-base font-bold text-error-color">
          {t.joinFailed(lang)}
        </p>
        <button type="button" onClick={onDropTicket} className="chunky-btn">
          {t.retry(lang)}
        </button>
      </div>
    );
  } else if (!state || !you) {
    body =
      status === "unreachable" ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
          <p role="alert" className="text-base font-bold text-error-color">
            {t.loadFailed(lang)}
          </p>
          <button type="button" onClick={retry} className="chunky-btn">
            {t.retry(lang)}
          </button>
          <Link href="/welcome" className="chunky-btn chunky-btn-secondary">
            {t.backToStart(lang)}
          </Link>
        </div>
      ) : status === "gone" ? (
        <Message text={t.gone(lang)} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
          <LoadingSpinner width="40px" />
          <p className="text-sm text-icon-color/70">{t.connecting(lang)}</p>
        </div>
      );
  } else if (status === "gone" && !final && phase !== "final" && phase !== "ended") {
    // The server kept dropping us mid-game (a refused reconnect, the rate
    // limit, the socket cap): the game may still be running.
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
        <p role="alert" className="text-base font-bold">
          {t.gone(lang)}
        </p>
        <button type="button" onClick={retry} className="chunky-btn">
          {t.retry(lang)}
        </button>
      </div>
    );
  } else if (phase === "final" || phase === "ended" || status === "gone") {
    // Ended in the lobby or before any result: no place or score to show.
    body =
      (final || phase === "final") &&
      !(isPlay ? playNeverPlayed(you, final) : gameNeverPlayed(questionIndex, you, final)) ? (
        <PlayFinal you={you} final={final} lang={lang} />
      ) : (
        <Message text={t.gone(lang)} />
      );
  } else if (phase === "play") {
    body = (
      <PlaySelf
        key={state.gameId}
        state={state}
        you={you}
        offset={offset}
        playNext={playNext}
        playAnswer={playAnswer}
        timeUp={timeUp}
        play={play}
        itemOpen={itemOpen}
        onOpenItem={() => setItemOpen(true)}
        lang={lang}
      />
    );
  } else if (phase === "lobby") {
    body = <PlayWaiting you={you} onSwitch={askSwitch} lang={lang} />;
  } else if (phase === "intro") {
    body = <PlayIntro key={questionIndex} state={state} lang={lang} />;
  } else if (phase === "watch") {
    body = (
      <PlayWatch
        key={questionIndex}
        attachment={state.question?.attachment ?? null}
        lang={lang}
      />
    );
  } else if (phase === "open" || phase === "closed") {
    const q = state.question;
    const sent = draft.outcome === "sent" || you.answeredCurrent;
    // Time is up on this phone even if no `closed` came (teacher offline).
    const timeUp = phase === "open" && timeRanOut(state.deadlineAt, now, offset);
    if (phase === "open" && q && !sent && draft.outcome !== "late" && !timeUp) {
      body = (
        <PlayQuestion
          key={questionIndex}
          state={state}
          question={q}
          now={now}
          offset={offset}
          draft={{
            picked: draft.picked,
            blanks: draft.blanks,
            sending: draft.outcome === "sending",
            failed: draft.outcome === "failed",
          }}
          ready={readyToSend(q, draft.picked, draft.blanks)}
          onTap={(index) => {
            if (q.type === "FILL_BLANK") return;
            const picked = toggleChoice(q.type, draft.picked, index);
            if (q.type !== "SINGLE") play("tap");
            if (q.type === "SINGLE") send(picked, []);
            else setDraft({ ...draft, picked, outcome: "idle" });
          }}
          onBlanks={(blanks) => setDraft({ ...draft, blanks, outcome: "idle" })}
          onSend={() => send(draft.picked, draft.blanks)}
          lang={lang}
        />
      );
    } else {
      body = (
        <PlaySent
          sent={sent}
          sending={draft.outcome === "sending"}
          open={phase === "open" && !timeUp}
          question={q}
          picked={draft.picked}
          blanks={draft.blanks}
          lang={lang}
        />
      );
    }
  } else if (
    phase === "reveal" &&
    you.last?.questionIndex !== questionIndex &&
    (you.answeredCurrent || draft.outcome === "sent")
  ) {
    // The new `state` came before this player's `you`: hold the sent screen
    // until the result for this question arrives.
    body = (
      <PlaySent
        sent
        sending={false}
        open={false}
        question={state.question}
        picked={draft.picked}
        blanks={draft.blanks}
        lang={lang}
      />
    );
  } else {
    // reveal, board
    body = (
      <PlayResult
        state={state}
        you={you}
        reveal={reveal}
        play={play}
        quiet={resultHeardBefore}
        lang={lang}
      />
    );
  }

  return (
    <div
      className={`relative flex min-h-dvh w-full flex-col overflow-x-hidden font-Anuphan text-icon-color ${
        blue
          ? "bg-gradient-to-br from-primary-color-focus to-primary-color"
          : "bg-background-color"
      }`}
    >
      <Header state={state} plain={over} blue={blue} seconds={seconds}
        muted={muted}
        onMute={setMuted}
        onSwitch={askSwitch}
        lang={lang}
      />
      <ReconnectStrip
        status={status}
        // In Play the phones go on without the teacher's screen.
        hostConnected={phase === "play" ? true : state?.hostConnected}
        paused={state?.paused}
        lang={lang}
      />
      {wipe > 0 && <div key={wipe} aria-hidden className="lq-wipe" />}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col">{body}</main>
      {prankedBy && noteGone !== prankedBy.id && (
        <PrankNote
          key={prankedBy.id}
          event={prankedBy}
          onDone={dismissNote}
          lang={lang}
        />
      )}
      <PlayItemSheet
        open={itemOpen}
        onClose={() => setItemOpen(false)}
        phase={phase}
        holds={you?.item === true}
        loadTargets={loadTargets}
        useItem={useItem}
        onUsed={() => play("used")}
        lang={lang}
      />
      <SwitchStudentSheet
        open={switching !== "no"}
        name={you?.name ?? ""}
        started={questionIndex >= 0 || phase === "play"}
        busy={switching === "leaving"}
        onCancel={() => setSwitching("no")}
        onConfirm={signOut}
        lang={lang}
      />
    </div>
  );
}

function Message({ text }: { text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 pb-6 text-center">
      <p className="text-base font-bold">{text}</p>
    </div>
  );
}
