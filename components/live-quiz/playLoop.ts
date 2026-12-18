import type {
  LivePhase,
  LivePlayAnswerAck,
  LivePlayNextAck,
  LivePlayResult,
  LivePlayTurn,
} from "../../interfaces/LiveQuiz";

/**
 * The phone's own loop during a Play game (student-paced):
 * loading (asking `play:next`) → question → sending → result → loading …
 * until the game leaves `play` (over).
 */
export type PlayLoopStep = "loading" | "question" | "sending" | "result" | "over";

export type PlayLoopState = {
  step: PlayLoopStep;
  turn: LivePlayTurn | null;
  result: LivePlayResult | null;
  /** busy: the last request was not taken (rate limit, timeout, no connection); try again. */
  error: "busy" | null;
};

type Refusal =
  | Extract<LivePlayNextAck, { ok: false }>["reason"]
  | Extract<LivePlayAnswerAck, { ok: false }>["reason"];

export type PlayLoopEvent =
  | { type: "opened"; turn: LivePlayTurn }
  | { type: "sent" }
  | { type: "answered"; result: LivePlayResult }
  | { type: "refused"; reason: Refusal }
  /**
   * Leave the result for the next question. `held`: the item sheet is open
   * (read when the timer fired), so the next question must not start yet.
   */
  | { type: "next"; held?: boolean }
  | { type: "phase"; phase: LivePhase };

export const INITIAL_PLAY_LOOP: PlayLoopState = {
  step: "loading",
  turn: null,
  result: null,
  error: null,
};

/** How long the result screen waits before the next question. */
export const RESULT_WAIT_MS = 2000;
/** …and while the player holds an item, so there is time to use it. */
export const RESULT_WAIT_ITEM_MS = 8000;

export function playLoop(state: PlayLoopState, event: PlayLoopEvent): PlayLoopState {
  if (state.step === "over") return state;
  switch (event.type) {
    case "opened":
      // A turn arriving while an answer is on its way or the result shows is
      // a late reply to an earlier request: the loop asks again after `next`.
      if (state.step !== "loading" && state.step !== "question") return state;
      return { step: "question", turn: event.turn, result: null, error: null };
    case "sent":
      if (state.step !== "question") return state;
      return { ...state, step: "sending", error: null };
    case "answered":
      if (state.step !== "question" && state.step !== "sending") return state;
      if (!state.turn || state.turn.round !== event.result.round) return state;
      return { ...state, step: "result", result: event.result, error: null };
    case "refused":
      switch (event.reason) {
        case "round":
        case "shape":
          // The server's idea of the current question differs: ask for it.
          return INITIAL_PLAY_LOOP;
        case "busy":
          return state.turn
            ? { step: "question", turn: state.turn, result: null, error: "busy" }
            : { ...INITIAL_PLAY_LOOP, error: "busy" };
        default:
          return { step: "over", turn: null, result: null, error: null };
      }
    case "next":
      if (state.step !== "result" || event.held) return state;
      return INITIAL_PLAY_LOOP;
    case "phase":
      if (event.phase === "play") return state;
      return { step: "over", turn: null, result: null, error: null };
  }
}

export function resultWaitMs(holdsItem: boolean): number {
  return holdsItem ? RESULT_WAIT_ITEM_MS : RESULT_WAIT_MS;
}

/** The item card opens the sheet only from a result still on screen. */
export function canOpenItem(state: PlayLoopState): boolean {
  return state.step === "result";
}

/**
 * Time left on the turn's own clock, by this phone's clock. `offset` is
 * server time minus phone time (the hook's `offset`).
 */
export function msLeft(turn: LivePlayTurn, nowMs: number, offset: number): number {
  return Math.max(0, turn.deadlineAt - offset - nowMs);
}
