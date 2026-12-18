import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type {
  LiveAnswer,
  LiveAnswerAck,
  LiveFinal,
  LiveItemAck,
  LiveItemEvent,
  LiveItemUse,
  LivePlayAnswer,
  LivePlayAnswerAck,
  LivePlayNextAck,
  LiveReveal,
  LiveState,
  LiveTarget,
  LiveTargetsAck,
  LiveYou,
} from "../../interfaces/LiveQuiz";
import { keepNewerYou } from "./playSelfView";

export type LivePlayerStatus =
  | "connecting"
  | "live"
  | "reconnecting"
  | "kicked"
  | "gone"
  /** The first connection kept failing: the screen offers Retry. */
  | "unreachable";

type ServerToClient = {
  state: (state: LiveState) => void;
  you: (you: LiveYou) => void;
  reveal: (reveal: LiveReveal) => void;
  final: (final: LiveFinal) => void;
  kicked: (payload: Record<string, never>) => void;
  item: (event: LiveItemEvent) => void;
};

type ClientToServer = {
  answer: (answer: LiveAnswer, ack: (result: LiveAnswerAck) => void) => void;
  leave: (payload: Record<string, never>, ack: (result: { ok: boolean }) => void) => void;
  "item:targets": (payload: Record<string, never>, ack: (result: LiveTargetsAck) => void) => void;
  "item:use": (use: LiveItemUse, ack: (result: LiveItemAck) => void) => void;
  "play:next": (payload: Record<string, never>, ack: (result: LivePlayNextAck) => void) => void;
  "play:answer": (answer: LivePlayAnswer, ack: (result: LivePlayAnswerAck) => void) => void;
  "play:time": (payload: Record<string, never>, ack: (result: { ok: boolean }) => void) => void;
};

type PlayerSocket = Socket<ServerToClient, ClientToServer>;

/** The answer for the current question, until the server acknowledges it. */
type Pending = {
  answer: LiveAnswer;
  /** How many times it has gone out: once, plus one re-send after a reconnect. */
  sends: number;
  done: boolean;
  resolve: (ack: LiveAnswerAck) => void;
  promise: Promise<LiveAnswerAck>;
};

const MAX_SENDS = 2;

// How long one send waits for the server's acknowledgement.
const ACK_TIMEOUT_MS = 10_000;

// How long asking for targets or using an item waits for the server. An item
// is never sent again by the hook: a second send could not do harm (the
// server answers `none`), but the screen decides whether to try again.
export const ITEM_ACK_TIMEOUT_MS = 5_000;

// How long a Play request (open the next question, send an answer, time up)
// waits for the server. None is re-sent by the hook: the loop on the screen
// asks again, and the server refuses a second answer for a round with `round`.
export const PLAY_ACK_TIMEOUT_MS = 5_000;

// Signing out waits this long at most for the server to take the player out.
export const LEAVE_TIMEOUT_MS = 2_000;

// A `busy` ack (the server's rate limit or a short hiccup) is sent again
// once after this pause, before the screen hears about it.
export const BUSY_RETRY_MS = 800;

// Back on screen after at least this long hidden (iPhone locked, Safari in
// the background), the connection is rebuilt: its WebSocket may be dead
// without a close event, which socket.io would notice only at its ping
// timeout. A quick app switch does not reconnect.
export const HIDDEN_RECONNECT_MS = 3_000;

// A server that drops us on purpose gets this many tries, with no connection
// lasting STABLE_CONNECTION_MS in between, before the game counts as gone.
// The gateway accepts every socket and then drops one whose ticket it refuses
// (game ended, never existed), so a refused ticket ends here too, not in
// connect_error. It also drops the oldest socket of a player with more than
// three: a fourth tab gets a `state`, then is pushed out again by the next
// one, so a `state` alone must not reset the count or the tabs cycle forever.
const MAX_SERVER_DROPS = 3;

// Wait this long times the try number before reconnecting after the server
// dropped us (1 s, 2 s, 3 s), so a refused ticket is not retried in a burst
// and a short server-side error is ridden out.
export const SERVER_DROP_RETRY_MS = 1000;

// A connection up this long counts as good: the drop count starts again.
export const STABLE_CONNECTION_MS = 15_000;

// Handshake failures before the first connect, before the phone stops
// trying and offers Retry (server down, or the origin check refusing us).
export const MAX_FIRST_CONNECT_ERRORS = 5;

function socketUrl(): string {
  const base = (process.env.NEXT_PUBLIC_SERVER_URL ?? "").replace(/\/+$/, "");
  return `${base}/live-quiz`;
}

/**
 * One player's connection to a live game. The ticket comes from a join call;
 * null means not joined yet (nothing connects).
 *
 * `offset` is server time minus this phone's time, in ms: a deadline on this
 * phone is `state.deadlineAt - offset`.
 *
 * `answer` keeps what it sent for the current question and re-sends it once
 * after a reconnect; the server's acknowledgement (which may be `duplicate`
 * when the first one did arrive) decides what the screen shows.
 */
export function useLiveQuizPlayer(ticket: string | null): {
  status: LivePlayerStatus;
  state: LiveState | null;
  you: LiveYou | null;
  reveal: LiveReveal | null;
  final: LiveFinal | null;
  offset: number;
  answer(a: LiveAnswer): Promise<LiveAnswerAck>;
  /**
   * After "unreachable", or "gone" because the server kept dropping us: try
   * to connect again (never after a kick).
   */
  retry(): void;
  /**
   * The student signs out: asks the server to take them out of the game. Always
   * settles, also offline or with a server that does not answer.
   */
  leave(): Promise<void>;
  /**
   * Play style: the latest `item` event that names this player as the one who
   * used it (`by`) or the victim (`to`); null until there is one.
   */
  itemEvent: LiveItemEvent | null;
  /** Play style: the players this one can use an item on; null on a refusal, a timeout or no connection. */
  loadTargets(): Promise<LiveTarget[] | null>;
  /**
   * Play style: use the held item. A timeout or no connection is
   * `{ ok: false, reason: 'busy' }`; nothing is re-sent automatically.
   */
  useItem(use: LiveItemUse): Promise<LiveItemAck>;
  /**
   * Play style: open this player's current question (the same one again
   * after a reload). A timeout or no connection is `{ ok: false, reason: 'busy' }`.
   */
  playNext(): Promise<LivePlayNextAck>;
  /**
   * Play style: answer the open question of `a.round`. A second call for the
   * same round while the first waits gets the same ack. A timeout or no
   * connection is `{ ok: false, reason: 'busy' }`; nothing is re-sent.
   */
  playAnswer(a: LivePlayAnswer): Promise<LivePlayAnswerAck>;
  /** Play style: this phone's clock reached `endsAt`. True once the game is at final or later. */
  timeUp(): Promise<boolean>;
  /**
   * The server dropped this ticket's socket before any state arrived: most
   * likely a game that has ended. The hook still retries; a screen holding
   * a ticket from an earlier visit can give up at once instead.
   */
  droppedBeforeState: boolean;
} {
  const [status, setStatus] = useState<LivePlayerStatus>("connecting");
  const [state, setState] = useState<LiveState | null>(null);
  const [you, setYou] = useState<LiveYou | null>(null);
  const [reveal, setReveal] = useState<LiveReveal | null>(null);
  const [final, setFinal] = useState<LiveFinal | null>(null);
  const [offset, setOffset] = useState(0);
  const [droppedBeforeState, setDroppedBeforeState] = useState(false);
  const [itemEvent, setItemEvent] = useState<LiveItemEvent | null>(null);

  const socketRef = useRef<PlayerSocket | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  // The Play answer on its way, so a double tap sends it once.
  const playAnswerRef = useRef<{ round: number; promise: Promise<LivePlayAnswerAck> } | null>(null);
  // Who this ticket plays as, from the server's `you` (pushed or in an ack):
  // an item event that names neither side as this player is not ours.
  const playerIdRef = useRef<string | null>(null);
  const retryRef = useRef<() => void>(() => {});
  // Set once the connection is over for good (or there is none): an answer
  // tapped after that settles at once, as nothing will ever acknowledge it.
  const endedRef = useRef<"phase" | "kicked" | null>(null);

  const settle = useCallback((pending: Pending, ack: LiveAnswerAck) => {
    if (pending.done) return;
    pending.done = true;
    if (pendingRef.current === pending) pendingRef.current = null;
    pending.resolve(ack);
  }, []);

  const send = useCallback(
    (pending: Pending) => {
      const socket = socketRef.current;
      // Only while connected: socket.io would otherwise buffer the emit and
      // send it again on its own when it reconnects.
      if (!socket?.connected || pending.done || pending.sends >= MAX_SENDS) {
        return;
      }
      pending.sends += 1;
      const sentAs = pending.sends;
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emit("answer", pending.answer, (err, ack) => {
          if (!err && !ack.ok && ack.reason === "busy" && pending.sends < MAX_SENDS) {
            // Not taken just now: send it once more after a short pause. If
            // the connection drops meanwhile, the reconnect sends it instead.
            setTimeout(() => send(pending), BUSY_RETRY_MS);
            return;
          }
          if (!err) {
            settle(pending, ack);
            return;
          }
          // No acknowledgement in time. A later send owns the answer now; a
          // dropped connection with a send left re-sends on reconnect.
          if (pending.sends !== sentAs) return;
          if (socket.connected || pending.sends >= MAX_SENDS) {
            settle(pending, { ok: false, reason: "phase" });
          }
        });
    },
    [settle],
  );

  useEffect(() => {
    setStatus("connecting");
    setState(null);
    setYou(null);
    setReveal(null);
    setFinal(null);
    setDroppedBeforeState(false);
    setItemEvent(null);
    playerIdRef.current = null;
    playAnswerRef.current = null;
    endedRef.current = ticket ? null : "phase";
    if (!ticket) return;

    const socket: PlayerSocket = io(socketUrl(), {
      transports: ["websocket"],
      auth: { ticket },
    });
    socketRef.current = socket;
    let connectedOnce = false;
    let kicked = false;
    let serverDrops = 0;
    let firstConnectErrors = 0;
    let gotState = false;
    let dropTimer: ReturnType<typeof setTimeout> | null = null;
    const clearDropTimer = () => {
      if (dropTimer) clearTimeout(dropTimer);
      dropTimer = null;
    };
    let stableTimer: ReturnType<typeof setTimeout> | null = null;
    const clearStableTimer = () => {
      if (stableTimer) clearTimeout(stableTimer);
      stableTimer = null;
    };

    retryRef.current = () => {
      if (kicked || socket.active) return;
      clearDropTimer();
      if (connectedOnce) {
        // Gone after the server kept dropping us: the game may well still
        // be running (a refused reconnect, the rate limit, the socket cap).
        // Start counting again; the server sends state and you on connect.
        serverDrops = 0;
        endedRef.current = null;
        setStatus("reconnecting");
      } else {
        firstConnectErrors = 0;
        setStatus("connecting");
      }
      socket.connect();
    };

    // Rebuilding a connection that looks up: our own disconnect() below must
    // not read as the end of the game.
    let refreshing = false;
    const refresh = () => {
      if (kicked || !socket.connected) return;
      refreshing = true;
      socket.disconnect();
      refreshing = false;
      socket.connect();
    };
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      if (away >= HIDDEN_RECONNECT_MS) refresh();
    };
    const canListen = typeof document !== "undefined" && typeof window !== "undefined";
    if (canListen) {
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("online", refresh);
    }

    // The connection is over for good: nothing will acknowledge the answer.
    const settleGone = () => {
      endedRef.current ??= "phase";
      const pending = pendingRef.current;
      if (pending) settle(pending, { ok: false, reason: "phase" });
    };

    socket.on("connect", () => {
      setStatus("live");
      connectedOnce = true;
      clearStableTimer();
      stableTimer = setTimeout(() => {
        stableTimer = null;
        serverDrops = 0;
      }, STABLE_CONNECTION_MS);
      // An answer tapped while offline goes out now; one already sent and
      // not yet acknowledged goes out once more (send() counts).
      const pending = pendingRef.current;
      if (pending) send(pending);
    });

    socket.on("connect_error", () => {
      if (socket.active) {
        if (!connectedOnce && ++firstConnectErrors >= MAX_FIRST_CONNECT_ERRORS) {
          // Never got in: stop trying and let the student retry by hand.
          socket.disconnect();
          setStatus("unreachable");
          return;
        }
        setStatus(connectedOnce ? "reconnecting" : "connecting");
      } else {
        // Only a handshake refusal by middleware lands here; the gateway has
        // none today (a refused ticket arrives as "io server disconnect").
        setStatus(kicked ? "kicked" : "gone");
        settleGone();
      }
    });

    socket.on("disconnect", (reason) => {
      clearStableTimer();
      if (kicked) {
        endedRef.current = "kicked";
        setStatus("kicked");
        return;
      }
      if (refreshing) {
        // refresh() connects again at once; a waiting answer is re-sent then.
        setStatus("reconnecting");
        return;
      }
      if (socket.active) {
        setStatus("reconnecting");
        return;
      }
      if (reason === "io server disconnect" && !gotState) setDroppedBeforeState(true);
      if (reason === "io server disconnect" && serverDrops < MAX_SERVER_DROPS) {
        // A server instance going away (another one takes the ticket), the
        // gateway refusing the ticket after accepting the socket, or this
        // player's socket cap. Try again after a growing pause;
        // MAX_SERVER_DROPS of these with no lasting connection between them
        // means the game is gone.
        serverDrops += 1;
        setStatus("reconnecting");
        clearDropTimer();
        dropTimer = setTimeout(() => {
          dropTimer = null;
          socket.connect();
        }, SERVER_DROP_RETRY_MS * serverDrops);
        return;
      }
      if (reason !== "io client disconnect") setStatus("gone");
      settleGone();
    });

    // A state read on another server instance just before a phase move can
    // arrive after the newer one: drop it (equal seq repeats the same phase).
    let lastSeq = -Infinity;
    socket.on("state", (next) => {
      if (next.seq < lastSeq) return;
      lastSeq = next.seq;
      gotState = true;
      setOffset(next.serverNow - Date.now());
      setState(next);
      const pending = pendingRef.current;
      if (pending && pending.answer.question !== next.questionIndex) {
        settle(pending, { ok: false, reason: "phase" });
      }
    });
    socket.on("you", (next) => {
      playerIdRef.current = next.playerId;
      // A pushed place update read before this phone's own answer landed
      // would put its round and item back: keep the newer one.
      setYou((current) => keepNewerYou(current, next));
    });
    socket.on("item", (event) => {
      const playerId = playerIdRef.current;
      if (!playerId) return;
      if (event.by.playerId !== playerId && event.to.playerId !== playerId) return;
      // The same event twice (a re-sent emit) keeps the copy already shown.
      setItemEvent((shown) => (shown?.id === event.id ? shown : event));
    });
    socket.on("reveal", setReveal);
    socket.on("final", setFinal);
    socket.on("kicked", () => {
      kicked = true;
      clearDropTimer();
      clearStableTimer();
      endedRef.current = "kicked";
      setStatus("kicked");
      const pending = pendingRef.current;
      if (pending) settle(pending, { ok: false, reason: "kicked" });
      socket.disconnect();
    });

    return () => {
      retryRef.current = () => {};
      if (canListen) {
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("online", refresh);
      }
      clearDropTimer();
      clearStableTimer();
      socket.removeAllListeners();
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
      endedRef.current ??= "phase";
      const pending = pendingRef.current;
      if (pending) settle(pending, { ok: false, reason: "phase" });
    };
  }, [ticket, send, settle]);

  const answer = useCallback(
    (a: LiveAnswer): Promise<LiveAnswerAck> => {
      if (endedRef.current) {
        return Promise.resolve({ ok: false, reason: endedRef.current });
      }
      const previous = pendingRef.current;
      // One answer per question: a second tap while the first is still on
      // its way waits for the same acknowledgement.
      if (previous && !previous.done) {
        if (previous.answer.question === a.question) return previous.promise;
        settle(previous, { ok: false, reason: "phase" });
      }
      let resolve: (ack: LiveAnswerAck) => void = () => {};
      const promise = new Promise<LiveAnswerAck>((r) => (resolve = r));
      const pending: Pending = {
        answer: a,
        sends: 0,
        done: false,
        resolve,
        promise,
      };
      pendingRef.current = pending;
      send(pending);
      return promise;
    },
    [send, settle],
  );

  const retry = useCallback(() => retryRef.current(), []);

  const leave = useCallback((): Promise<void> => {
    const socket = socketRef.current;
    if (!socket?.connected) return Promise.resolve();
    return new Promise((resolve) => {
      socket.timeout(LEAVE_TIMEOUT_MS).emit("leave", {}, () => resolve());
    });
  }, []);

  const loadTargets = useCallback((): Promise<LiveTarget[] | null> => {
    const socket = socketRef.current;
    if (!socket?.connected) return Promise.resolve(null);
    return new Promise((resolve) => {
      socket
        .timeout(ITEM_ACK_TIMEOUT_MS)
        .emit("item:targets", {}, (err, ack) => {
          resolve(!err && ack?.ok ? ack.targets : null);
        });
    });
  }, []);

  // A `you` inside an ack replaces the hook's, unless the ticket changed
  // since the request went out (an older server's ack may carry none).
  const takeYou = useCallback((socket: PlayerSocket, next: LiveYou | undefined) => {
    if (!next || socketRef.current !== socket) return;
    playerIdRef.current = next.playerId;
    setYou(next);
  }, []);

  const useItem = useCallback(
    (use: LiveItemUse): Promise<LiveItemAck> => {
      const busy: LiveItemAck = { ok: false, reason: "busy" };
      const socket = socketRef.current;
      // Only while connected: socket.io would otherwise buffer the emit and
      // send it on its own after a reconnect.
      if (!socket?.connected) return Promise.resolve(busy);
      return new Promise((resolve) => {
        socket
          .timeout(ITEM_ACK_TIMEOUT_MS)
          .emit("item:use", use, (err, ack) => {
            if (err || !ack) return resolve(busy);
            if (ack.ok) takeYou(socket, ack.you);
            resolve(ack);
          });
      });
    },
    [takeYou],
  );

  const playNext = useCallback((): Promise<LivePlayNextAck> => {
    if (endedRef.current === "kicked") return Promise.resolve({ ok: false, reason: "kicked" });
    const busy: LivePlayNextAck = { ok: false, reason: "busy" };
    const socket = socketRef.current;
    if (!socket?.connected) return Promise.resolve(busy);
    return new Promise((resolve) => {
      socket
        .timeout(PLAY_ACK_TIMEOUT_MS)
        .emit("play:next", {}, (err, ack) => {
          if (err || !ack) return resolve(busy);
          if (ack.ok) takeYou(socket, ack.you);
          resolve(ack);
        });
    });
  }, [takeYou]);

  const playAnswer = useCallback(
    (a: LivePlayAnswer): Promise<LivePlayAnswerAck> => {
      if (endedRef.current === "kicked") return Promise.resolve({ ok: false, reason: "kicked" });
      const waiting = playAnswerRef.current;
      if (waiting && waiting.round === a.round) return waiting.promise;
      const busy: LivePlayAnswerAck = { ok: false, reason: "busy" };
      const socket = socketRef.current;
      if (!socket?.connected) return Promise.resolve(busy);
      const promise = new Promise<LivePlayAnswerAck>((resolve) => {
        socket
          .timeout(PLAY_ACK_TIMEOUT_MS)
          .emit("play:answer", a, (err, ack) => {
            if (playAnswerRef.current?.promise === promise) playAnswerRef.current = null;
            if (err || !ack) return resolve(busy);
            if (ack.ok) takeYou(socket, ack.you);
            resolve(ack);
          });
      });
      playAnswerRef.current = { round: a.round, promise };
      return promise;
    },
    [takeYou],
  );

  const timeUp = useCallback((): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket?.connected) return Promise.resolve(false);
    return new Promise((resolve) => {
      socket
        .timeout(PLAY_ACK_TIMEOUT_MS)
        .emit("play:time", {}, (err, ack) => resolve(!err && ack?.ok === true));
    });
  }, []);

  return {
    status,
    state,
    you,
    reveal,
    final,
    offset,
    answer,
    retry,
    leave,
    droppedBeforeState,
    itemEvent,
    loadTargets,
    useItem,
    playNext,
    playAnswer,
    timeUp,
  };
}
