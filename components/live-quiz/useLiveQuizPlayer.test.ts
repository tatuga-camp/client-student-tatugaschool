// useLiveQuizPlayer under a tiny hook runtime: no browser DOM and no server.
// "react" and "socket.io-client" are swapped for fakes while the hook module
// loads (tsx runs this file as CommonJS, so Module._load can be patched).
import test, { afterEach, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import type {
  LiveAnswerAck,
  LiveItemAck,
  LiveItemEvent,
  LivePlayAnswerAck,
  LivePlayNextAck,
  LivePlayTurn,
  LiveState,
  LiveTarget,
  LiveTargetsAck,
  LiveYou,
} from "../../interfaces/LiveQuiz";

// ---------------------------------------------------------------- fake React

type EffectSlot = { deps?: unknown[]; cleanup?: void | (() => void) };
let slots: unknown[] = [];
let cursor = 0;
let queuedEffects: { index: number; run: () => void | (() => void) }[] = [];
let rerender: (() => void) | null = null;
let rendering = false;
let dirty = false;

function depsChanged(a?: unknown[], b?: unknown[]) {
  if (!a || !b) return true;
  return a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
}

const fakeReact = {
  useState<T>(init: T | (() => T)) {
    const i = cursor++;
    if (!(i in slots)) {
      slots[i] = {
        value: typeof init === "function" ? (init as () => T)() : init,
      };
    }
    const slot = slots[i] as { value: T };
    const set = (next: T | ((p: T) => T)) => {
      const value =
        typeof next === "function" ? (next as (p: T) => T)(slot.value) : next;
      if (Object.is(value, slot.value)) return;
      slot.value = value;
      if (rendering) dirty = true;
      else rerender?.();
    };
    return [slot.value, set] as const;
  },
  useRef<T>(init: T) {
    const i = cursor++;
    if (!(i in slots)) slots[i] = { current: init };
    return slots[i] as { current: T };
  },
  useCallback<T>(fn: T, deps: unknown[]) {
    const i = cursor++;
    const prev = slots[i] as { fn: T; deps: unknown[] } | undefined;
    if (prev && !depsChanged(prev.deps, deps)) return prev.fn;
    slots[i] = { fn, deps };
    return fn;
  },
  useEffect(run: () => void | (() => void), deps?: unknown[]) {
    const i = cursor++;
    const prev = slots[i] as EffectSlot | undefined;
    if (prev && !depsChanged(prev.deps, deps)) return;
    slots[i] = { deps, cleanup: prev?.cleanup };
    queuedEffects.push({ index: i, run });
  },
};

function renderHook<T>(hook: () => T) {
  const box = { current: undefined as unknown as T };
  const render = () => {
    do {
      dirty = false;
      rendering = true;
      cursor = 0;
      box.current = hook();
      const effects = queuedEffects;
      queuedEffects = [];
      for (const { index, run } of effects) {
        const slot = slots[index] as EffectSlot;
        if (typeof slot.cleanup === "function") slot.cleanup();
        slot.cleanup = run();
      }
      rendering = false;
    } while (dirty);
  };
  rerender = render;
  render();
  return {
    result: box,
    unmount() {
      for (const slot of slots) {
        const s = slot as EffectSlot | undefined;
        if (s && "cleanup" in s && typeof s.cleanup === "function") s.cleanup();
      }
      rerender = null;
    },
  };
}

// ------------------------------------------------------- fake socket.io-client

type Ack = (err: Error | null, ack?: unknown) => void;

class FakeSocket {
  connected = false;
  active = true;
  handlers = new Map<string, ((...a: unknown[]) => void)[]>();
  emits: { event: string; payload: unknown; ack: Ack }[] = [];
  constructor(
    public url: string,
    public opts: { transports: string[]; auth: { ticket: string } },
  ) {}
  on(event: string, fn: (...a: unknown[]) => void) {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), fn]);
    return this;
  }
  fire(event: string, ...args: unknown[]) {
    for (const fn of this.handlers.get(event) ?? []) fn(...args);
  }
  removeAllListeners() {
    this.handlers.clear();
    return this;
  }
  timeout(_ms: number) {
    return {
      emit: (event: string, payload: unknown, ack: Ack) => {
        this.emits.push({ event, payload, ack });
      },
    };
  }
  connect() {
    this.active = true;
    return this;
  }
  disconnect() {
    this.active = false;
    if (this.connected) {
      this.connected = false;
      this.failAcks();
      this.fire("disconnect", "io client disconnect");
    }
    return this;
  }
  // --- test controls
  serverConnect() {
    this.connected = true;
    this.fire("connect");
  }
  /** socket.io v4.6+: acks waiting with a timeout get an error on close. */
  failAcks() {
    const waiting = this.emits.filter((e) => !(e as { done?: boolean }).done);
    for (const e of waiting) {
      (e as { done?: boolean }).done = true;
      e.ack(new Error("socket has been disconnected"));
    }
  }
  transportDrop() {
    this.connected = false;
    this.failAcks();
    this.fire("disconnect", "transport close");
  }
  ackLast(ack: LiveAnswerAck | LiveItemAck | LiveTargetsAck | LivePlayNextAck | LivePlayAnswerAck | { ok: boolean }) {
    const e = this.emits[this.emits.length - 1] as {
      ack: Ack;
      done?: boolean;
    };
    e.done = true;
    e.ack(null, ack);
  }
}

let sockets: FakeSocket[] = [];
const fakeIo = {
  io(url: string, opts: FakeSocket["opts"]) {
    const s = new FakeSocket(url, opts);
    sockets.push(s);
    return s;
  },
};

// Load the hook with the fakes in place.
const ModuleAny = Module as unknown as {
  _load: (request: string, ...rest: unknown[]) => unknown;
};
const realLoad = ModuleAny._load;
ModuleAny._load = function (request: string, ...rest: unknown[]) {
  if (request === "react") return fakeReact;
  if (request === "socket.io-client") return fakeIo;
  return realLoad.call(this, request, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { useLiveQuizPlayer, SERVER_DROP_RETRY_MS, STABLE_CONNECTION_MS, BUSY_RETRY_MS, HIDDEN_RECONNECT_MS } = require("./useLiveQuizPlayer") as typeof import("./useLiveQuizPlayer");
ModuleAny._load = realLoad;

// ------------------------------------------------------------------- helpers

function stateFor(
  questionIndex: number,
  serverNow = Date.now(),
  seq = questionIndex + 1,
): LiveState {
  return {
    seq,
    gameId: "g1",
    title: "Quiz",
    phase: "open",
    settings: {
      access: "SUBJECT",
      questionOnPhones: true,
      speedBonus: true,
      sound: true,
      secondsPerQuestion: 20,
      style: "CLASSIC",
    },
    questionIndex,
    questionCount: 3,
    question: null,
    openedAt: serverNow,
    deadlineAt: serverNow + 20_000,
    serverNow,
    playerCount: 2,
    answeredCount: 0,
    paused: false,
    hostConnected: true,
    waitingCount: 0,
  };
}

/** Resolves to the ack, or "pending" if the promise has not settled yet. */
async function peek<T>(p: Promise<T>) {
  return Promise.race([
    p,
    new Promise<"pending">((r) => setImmediate(() => r("pending"))),
  ]);
}

beforeEach(() => {
  slots = [];
  queuedEffects = [];
  sockets = [];
  mock.timers.enable({ apis: ["setTimeout"] });
});

afterEach(() => {
  mock.timers.reset();
});

// --------------------------------------------------------------------- tests

// An answer that never settles must fail the test, not hang the run.
const it = (name: string, fn: () => void | Promise<void>) =>
  test(name, { timeout: 2_000 }, fn);

it("leave: waits for the server, and settles at once when offline or on no answer", async () => {
  const h = renderHook(() => useLiveQuizPlayer("t1"));
  await h.result.current.leave();
  assert.equal(sockets[0].emits.length, 0, "offline: nothing sent");

  sockets[0].serverConnect();
  let done = false;
  const left = h.result.current.leave().then(() => (done = true));
  assert.equal(sockets[0].emits[0].event, "leave");
  await new Promise((r) => setImmediate(r));
  assert.equal(done, false);
  sockets[0].emits[0].ack(new Error("operation has timed out"));
  await left;
  h.unmount();
});

it("no ticket: nothing connects", () => {
  const h = renderHook(() => useLiveQuizPlayer(null));
  assert.equal(sockets.length, 0);
  assert.equal(h.result.current.status, "connecting");
  h.unmount();
});

it("connects to /live-quiz over WebSocket only, with the ticket", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  assert.equal(sockets.length, 1);
  assert.match(sockets[0].url, /\/live-quiz$/);
  assert.deepEqual(sockets[0].opts.transports, ["websocket"]);
  assert.deepEqual(sockets[0].opts.auth, { ticket: "T1" });
  sockets[0].serverConnect();
  assert.equal(h.result.current.status, "live");
  h.unmount();
});

it("offset is server time minus phone time", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  sockets[0].serverConnect();
  const serverNow = Date.now() + 5_000;
  sockets[0].fire("state", stateFor(0, serverNow));
  const off = h.result.current.offset;
  assert.ok(off > 4_900 && off <= 5_000, `offset ${off}`);
  assert.equal(h.result.current.state?.questionIndex, 0);
  h.unmount();
});

it("an answer goes out once; the ack settles it", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(0));
  const p = h.result.current.answer({ question: 0, choices: [1] });
  assert.equal(s.emits.length, 1);
  assert.equal(s.emits[0].event, "answer");
  assert.deepEqual(s.emits[0].payload, { question: 0, choices: [1] });
  assert.equal(await peek(p), "pending");
  s.ackLast({ ok: true });
  assert.deepEqual(await p, { ok: true });
  h.unmount();
});

it("a second tap on the same question waits for the first ack", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p1 = h.result.current.answer({ question: 0, choices: [1] });
  const p2 = h.result.current.answer({ question: 0, choices: [2] });
  assert.equal(p1, p2);
  assert.equal(s.emits.length, 1);
  s.ackLast({ ok: true });
  assert.deepEqual(await p2, { ok: true });
  h.unmount();
});

it("a dropped connection re-sends the answer once after reconnect, and the ack decides", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(0));
  const p = h.result.current.answer({ question: 0, choices: [3] });
  assert.equal(s.emits.length, 1);

  s.transportDrop();
  assert.equal(h.result.current.status, "reconnecting");
  assert.equal(await peek(p), "pending", "a drop alone must not settle it");

  s.serverConnect();
  assert.equal(h.result.current.status, "live");
  assert.equal(s.emits.length, 2, "re-sent once on reconnect");
  assert.deepEqual(s.emits[1].payload, { question: 0, choices: [3] });

  // The first one did arrive: the server refuses the copy as a duplicate.
  s.ackLast({ ok: false, reason: "duplicate" });
  assert.deepEqual(await p, { ok: false, reason: "duplicate" });

  // Another drop and reconnect sends nothing more.
  s.transportDrop();
  s.serverConnect();
  assert.equal(s.emits.length, 2);
  h.unmount();
});

it("only one re-send: a second drop with no ack settles as phase", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, blanks: ["ก"] });
  s.transportDrop();
  s.serverConnect();
  assert.equal(s.emits.length, 2);
  s.transportDrop();
  assert.deepEqual(await p, { ok: false, reason: "phase" });
  s.serverConnect();
  assert.equal(s.emits.length, 2);
  h.unmount();
});

it("an answer tapped while offline goes out on reconnect", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.transportDrop();
  const p = h.result.current.answer({ question: 1, choices: [0] });
  assert.equal(s.emits.length, 0, "nothing is buffered by socket.io");
  s.serverConnect();
  assert.equal(s.emits.length, 1);
  s.ackLast({ ok: true });
  assert.deepEqual(await p, { ok: true });
  h.unmount();
});

it("a state for the next question settles a waiting answer as phase", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(0));
  const p = h.result.current.answer({ question: 0, choices: [0] });
  s.fire("state", stateFor(0));
  assert.equal(await peek(p), "pending", "same question keeps waiting");
  s.fire("state", stateFor(1));
  assert.deepEqual(await p, { ok: false, reason: "phase" });
  h.unmount();
});

it("a state with a lower seq than the last one shown is dropped; an equal seq is applied", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(1, Date.now(), 5));
  // Read on another instance before the move, delivered after it.
  s.fire("state", stateFor(0, Date.now(), 4));
  assert.equal(h.result.current.state?.questionIndex, 1);
  assert.equal(h.result.current.state?.seq, 5);
  // Same seq (an answered-count update) is still shown.
  s.fire("state", { ...stateFor(1, Date.now(), 5), answeredCount: 2 });
  assert.equal(h.result.current.state?.answeredCount, 2);
  h.unmount();
});

it("the seq guard starts again with a new ticket", () => {
  let ticket = "T1";
  const h = renderHook(() => useLiveQuizPlayer(ticket));
  sockets[0].serverConnect();
  sockets[0].fire("state", stateFor(2, Date.now(), 9));
  ticket = "T2";
  rerender?.();
  sockets[1].serverConnect();
  sockets[1].fire("state", stateFor(0, Date.now(), 1));
  assert.equal(h.result.current.state?.seq, 1);
  h.unmount();
});

it("kicked: status kicked, a waiting answer settles as kicked", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, choices: [0] });
  s.fire("kicked", {});
  assert.equal(h.result.current.status, "kicked");
  assert.deepEqual(await p, { ok: false, reason: "kicked" });
  assert.equal(s.active, false, "the socket is closed, no reconnect");
  h.unmount();
});

it("a refused ticket (connect_error, not active) is gone and settles", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, choices: [0] });
  s.transportDrop();
  s.active = false;
  s.fire("connect_error", new Error("LIVE_TICKET"));
  assert.equal(h.result.current.status, "gone");
  assert.deepEqual(await p, { ok: false, reason: "phase" });
  h.unmount();
});

it("a connect_error while socket.io retries is connecting, then reconnecting", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.fire("connect_error", new Error("xhr poll error"));
  assert.equal(h.result.current.status, "connecting");
  s.serverConnect();
  s.transportDrop();
  s.fire("connect_error", new Error("websocket error"));
  assert.equal(h.result.current.status, "reconnecting");
  h.unmount();
});

it("a handshake that keeps failing before the first connect is unreachable; retry tries again", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  for (let i = 0; i < 4; i++) s.fire("connect_error", new Error("websocket error"));
  assert.equal(h.result.current.status, "connecting");
  s.fire("connect_error", new Error("websocket error"));
  assert.equal(h.result.current.status, "unreachable");
  assert.equal(s.active, false, "stopped trying");
  h.result.current.retry();
  assert.equal(h.result.current.status, "connecting");
  assert.equal(s.active, true, "socket.connect() was called");
  // The count starts again after a retry.
  for (let i = 0; i < 4; i++) s.fire("connect_error", new Error("websocket error"));
  assert.equal(h.result.current.status, "connecting");
  s.serverConnect();
  assert.equal(h.result.current.status, "live");
  h.unmount();
});

it("connect_errors after a first connect never read as unreachable", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.transportDrop();
  for (let i = 0; i < 10; i++) s.fire("connect_error", new Error("websocket error"));
  assert.equal(h.result.current.status, "reconnecting");
  assert.equal(s.active, true);
  h.unmount();
});

/** The server drops the socket on purpose ("io server disconnect"). */
function serverDrop(s: FakeSocket) {
  s.connected = false;
  s.active = false;
  s.fire("disconnect", "io server disconnect");
}

it("a server-side drop reconnects by hand after a growing pause, up to three short-lived tries", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  for (let i = 1; i <= 3; i++) {
    serverDrop(s);
    assert.equal(h.result.current.status, "reconnecting");
    mock.timers.tick(SERVER_DROP_RETRY_MS * i - 1);
    assert.equal(s.active, false, `no reconnect before pause ${i}`);
    mock.timers.tick(1);
    assert.equal(s.active, true, "socket.connect() was called");
    s.serverConnect();
  }
  serverDrop(s);
  assert.equal(h.result.current.status, "gone");
  h.unmount();
});

it("a server drop before any state is reported, so a stored ticket can be dropped at once", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  assert.equal(h.result.current.droppedBeforeState, false);
  s.serverConnect();
  serverDrop(s);
  assert.equal(h.result.current.droppedBeforeState, true);
  // The hook itself still retries: only the screen decides to give up.
  assert.equal(h.result.current.status, "reconnecting");
  h.unmount();
});

it("a server drop after a state is not reported as a refusal", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(0));
  serverDrop(s);
  assert.equal(h.result.current.droppedBeforeState, false);
  assert.equal(h.result.current.status, "reconnecting");
  h.unmount();
});

it("a state right after reconnecting does not reset the drop count (a capped tab stops)", () => {
  // A fourth tab of one player: each connect gets a state, then the server
  // pushes it out again when another tab takes the slot.
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(0));
  for (let i = 1; i <= 3; i++) {
    serverDrop(s);
    mock.timers.tick(SERVER_DROP_RETRY_MS * i);
    s.serverConnect();
    s.fire("state", stateFor(0));
  }
  serverDrop(s);
  assert.equal(h.result.current.status, "gone");
  mock.timers.tick(60_000);
  assert.equal(s.active, false, "no further reconnect");
  h.unmount();
});

it("a connection that lasts resets the drop count", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  for (let i = 1; i <= 3; i++) {
    serverDrop(s);
    mock.timers.tick(SERVER_DROP_RETRY_MS * i);
    s.serverConnect();
  }
  // Up long enough: a later drop starts counting from one again.
  mock.timers.tick(STABLE_CONNECTION_MS);
  serverDrop(s);
  assert.equal(h.result.current.status, "reconnecting");
  mock.timers.tick(SERVER_DROP_RETRY_MS);
  assert.equal(s.active, true, "first pause again");
  h.unmount();
});

it("unmounting during the pause after a server drop never reconnects", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.connected = false;
  s.active = false;
  s.fire("disconnect", "io server disconnect");
  h.unmount();
  mock.timers.tick(SERVER_DROP_RETRY_MS);
  assert.equal(s.active, false);
});

it("a new ticket closes the old socket and starts clean", () => {
  let ticket = "T1";
  const h = renderHook(() => useLiveQuizPlayer(ticket));
  sockets[0].serverConnect();
  sockets[0].fire("state", stateFor(0));
  ticket = "T2";
  rerender?.();
  assert.equal(sockets.length, 2);
  assert.equal(sockets[0].active, false);
  assert.equal(h.result.current.state, null);
  assert.equal(h.result.current.status, "connecting");
  h.unmount();
});

it("an answer after the game is gone settles at once as phase", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.active = false;
  s.fire("connect_error", new Error("refused"));
  assert.equal(h.result.current.status, "gone");
  const p = h.result.current.answer({ question: 0, choices: [0] });
  assert.deepEqual(await peek(p), { ok: false, reason: "phase" });
  h.unmount();
});

it("an answer after a kick settles at once as kicked, and sends nothing", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("kicked", {});
  const before = s.emits.length;
  const p = h.result.current.answer({ question: 0, choices: [0] });
  assert.deepEqual(await peek(p), { ok: false, reason: "kicked" });
  assert.equal(s.emits.length, before);
  h.unmount();
});

it("an answer after the server drops us for good settles at once", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  for (let i = 1; i <= 3; i++) {
    serverDrop(s);
    mock.timers.tick(SERVER_DROP_RETRY_MS * i);
    s.serverConnect();
  }
  s.connected = false;
  s.active = false;
  s.fire("disconnect", "io server disconnect");
  assert.equal(h.result.current.status, "gone");
  const p = h.result.current.answer({ question: 0, choices: [0] });
  assert.deepEqual(await peek(p), { ok: false, reason: "phase" });
  h.unmount();
});

it("an ack that times out on a live connection settles as phase", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, choices: [2] });
  assert.equal(s.emits.length, 1);
  s.emits[0].ack(new Error("operation has timed out"));
  assert.deepEqual(await peek(p), { ok: false, reason: "phase" });
  // A tap on the next question starts a fresh send.
  const p2 = h.result.current.answer({ question: 1, choices: [0] });
  assert.equal(s.emits.length, 2);
  s.ackLast({ ok: true });
  assert.deepEqual(await p2, { ok: true });
  h.unmount();
});

it("a late timeout from the first send does not settle the re-sent answer", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, choices: [1] });
  const first = s.emits[0];
  // The connection drops without failing the first ack (it times out later).
  s.connected = false;
  s.fire("disconnect", "transport close");
  s.serverConnect();
  assert.equal(s.emits.length, 2, "re-sent once on reconnect");
  first.ack(new Error("operation has timed out"));
  assert.equal(await peek(p), "pending", "the second send owns the answer");
  s.ackLast({ ok: true });
  assert.deepEqual(await p, { ok: true });
  h.unmount();
});

it("never more than one re-send, even when drops leave the acks waiting", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, choices: [1] });
  // Drops that do not fail the waiting acks (they time out later).
  for (let i = 0; i < 3; i++) {
    s.connected = false;
    s.fire("disconnect", "transport close");
    s.serverConnect();
  }
  assert.equal(s.emits.length, 2, "first send plus one re-send only");
  assert.equal(await peek(p), "pending");
  s.ackLast({ ok: false, reason: "duplicate" });
  assert.deepEqual(await p, { ok: false, reason: "duplicate" });
  h.unmount();
});

it("an answer for a new question replaces a waiting one, which settles as phase", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p0 = h.result.current.answer({ question: 0, choices: [1] });
  const p1 = h.result.current.answer({ question: 1, choices: [2] });
  assert.notEqual(p0, p1);
  assert.deepEqual(await peek(p0), { ok: false, reason: "phase" });
  assert.equal(s.emits.length, 2);
  s.ackLast({ ok: true });
  assert.deepEqual(await p1, { ok: true });
  h.unmount();
});

it("an ack for an answer that already settled changes nothing", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(0));
  const p = h.result.current.answer({ question: 0, choices: [1] });
  s.fire("state", stateFor(1));
  assert.deepEqual(await p, { ok: false, reason: "phase" });
  s.ackLast({ ok: true });
  assert.deepEqual(await p, { ok: false, reason: "phase" });
  h.unmount();
});

it("unmounting settles a waiting answer and closes the socket", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, choices: [0] });
  h.unmount();
  assert.equal(s.active, false);
  assert.deepEqual(await peek(p), { ok: false, reason: "phase" });
});

it("a busy ack is sent again once after a pause; the second ack decides", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(0));
  const p = h.result.current.answer({ question: 0, choices: [1] });
  s.ackLast({ ok: false, reason: "busy" });
  assert.equal(await peek(p), "pending", "busy is not shown to the screen yet");
  mock.timers.tick(BUSY_RETRY_MS - 1);
  assert.equal(s.emits.length, 1);
  mock.timers.tick(1);
  assert.equal(s.emits.length, 2, "sent again after the pause");
  assert.deepEqual(s.emits[1].payload, { question: 0, choices: [1] });
  s.ackLast({ ok: true });
  assert.deepEqual(await p, { ok: true });
  h.unmount();
});

it("a second busy ack settles as busy (the screen offers Send again)", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, choices: [1] });
  s.ackLast({ ok: false, reason: "busy" });
  mock.timers.tick(BUSY_RETRY_MS);
  s.ackLast({ ok: false, reason: "busy" });
  assert.deepEqual(await p, { ok: false, reason: "busy" });
  mock.timers.tick(BUSY_RETRY_MS * 5);
  assert.equal(s.emits.length, 2, "no third send");
  h.unmount();
});

it("a busy pause cut by a drop: the reconnect sends it, the timer adds nothing", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.answer({ question: 0, choices: [1] });
  s.ackLast({ ok: false, reason: "busy" });
  s.transportDrop();
  s.serverConnect();
  assert.equal(s.emits.length, 2);
  mock.timers.tick(BUSY_RETRY_MS);
  assert.equal(s.emits.length, 2);
  s.ackLast({ ok: false, reason: "duplicate" });
  assert.deepEqual(await p, { ok: false, reason: "duplicate" });
  h.unmount();
});

it("gone after repeated server drops: retry connects again and counts drops from one", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("state", stateFor(0));
  for (let i = 1; i <= 3; i++) {
    serverDrop(s);
    mock.timers.tick(SERVER_DROP_RETRY_MS * i);
    s.serverConnect();
  }
  serverDrop(s);
  assert.equal(h.result.current.status, "gone");
  h.result.current.retry();
  assert.equal(s.active, true, "socket.connect() was called");
  assert.equal(h.result.current.status, "reconnecting");
  s.serverConnect();
  assert.equal(h.result.current.status, "live");
  // Answers go out again.
  h.result.current.answer({ question: 0, choices: [0] });
  assert.equal(s.emits.length, 1);
  // A drop now is the first of three again, not the end.
  serverDrop(s);
  assert.equal(h.result.current.status, "reconnecting");
  h.unmount();
});

it("retry does nothing after a kick", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("kicked", {});
  h.result.current.retry();
  assert.equal(s.active, false);
  assert.equal(h.result.current.status, "kicked");
  h.unmount();
});

// ------------------------------------------- back on screen / back online

type FakeDocument = EventTarget & { visibilityState: "visible" | "hidden" };
const g = globalThis as unknown as { document?: FakeDocument; window?: EventTarget };

function withPage(fn: (doc: FakeDocument, win: EventTarget) => Promise<void> | void) {
  return async () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: "visible" as const }) as FakeDocument;
    const win = new EventTarget();
    g.document = doc;
    g.window = win;
    mock.timers.reset();
    mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
    try {
      await fn(doc, win);
    } finally {
      delete g.document;
      delete g.window;
    }
  };
}

function setVisibility(doc: FakeDocument, v: "visible" | "hidden") {
  doc.visibilityState = v;
  doc.dispatchEvent(new Event("visibilitychange"));
}

it(
  "back on screen after a long time hidden: a fresh connection, never 'gone'; a waiting answer is re-sent",
  withPage(async (doc) => {
    const h = renderHook(() => useLiveQuizPlayer("T1"));
    const s = sockets[0];
    s.serverConnect();
    s.fire("state", stateFor(0));
    const p = h.result.current.answer({ question: 0, choices: [2] });
    setVisibility(doc, "hidden");
    mock.timers.tick(HIDDEN_RECONNECT_MS);
    // Looks connected (a dead WebSocket with no close event).
    assert.equal(s.connected, true);
    setVisibility(doc, "visible");
    assert.equal(s.connected, false, "the old connection was closed");
    assert.equal(s.active, true, "and a new one started");
    assert.equal(h.result.current.status, "reconnecting");
    assert.equal(await peek(p), "pending", "the answer is not given up");
    s.serverConnect();
    assert.equal(h.result.current.status, "live");
    assert.equal(s.emits.length, 2, "re-sent on the fresh connection");
    s.ackLast({ ok: false, reason: "duplicate" });
    assert.deepEqual(await p, { ok: false, reason: "duplicate" });
    // An answer still goes out afterwards: the game was not marked over.
    const p2 = h.result.current.answer({ question: 1, choices: [0] });
    assert.equal(s.emits.length, 3);
    s.ackLast({ ok: true });
    assert.deepEqual(await p2, { ok: true });
    h.unmount();
  }),
);

it(
  "a quick app switch does not reconnect",
  withPage((doc) => {
    const h = renderHook(() => useLiveQuizPlayer("T1"));
    const s = sockets[0];
    s.serverConnect();
    setVisibility(doc, "hidden");
    mock.timers.tick(HIDDEN_RECONNECT_MS - 1);
    setVisibility(doc, "visible");
    assert.equal(s.connected, true);
    assert.equal(h.result.current.status, "live");
    h.unmount();
  }),
);

it(
  "back online: a connection that looks up is rebuilt",
  withPage((_doc, win) => {
    const h = renderHook(() => useLiveQuizPlayer("T1"));
    const s = sockets[0];
    s.serverConnect();
    win.dispatchEvent(new Event("online"));
    assert.equal(s.connected, false);
    assert.equal(s.active, true);
    assert.equal(h.result.current.status, "reconnecting");
    h.unmount();
    // Listeners are gone after unmount.
    const before = sockets.length;
    win.dispatchEvent(new Event("online"));
    assert.equal(sockets.length, before);
  }),
);

// ------------------------------------------------------- Play style: items

function youFor(playerId: string, extra: Partial<LiveYou> = {}): LiveYou {
  return {
    playerId,
    name: "Me",
    photo: "",
    gameScore: 1000,
    place: 2,
    gapToNext: 100,
    nextName: "Ann",
    last: null,
    answeredCurrent: false,
    ...extra,
  };
}

function itemEvent(id: string, by: string, to: string, extra: Partial<LiveItemEvent> = {}): LiveItemEvent {
  return {
    id,
    kind: "steal",
    by: { playerId: by, name: by, photo: "", before: 500, after: 700 },
    to: { playerId: to, name: to, photo: "", before: 900, after: 700 },
    amount: 200,
    at: 1_000,
    ...extra,
  };
}

const target = (playerId: string, place: number): LiveTarget => ({
  playerId,
  name: playerId,
  photo: "",
  place,
  gameScore: 1000 - place,
  shielded: false,
});

it("a you without item or round (Classic, old server) is shown as it came; no item event yet", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const old = youFor("p1");
  s.fire("you", old);
  assert.equal(h.result.current.you, old);
  assert.equal(h.result.current.you?.item, undefined);
  assert.equal(h.result.current.you?.round, undefined);
  assert.equal(h.result.current.itemEvent, null);
  h.unmount();
});

it("a you with item and round keeps them", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("you", youFor("p1", { item: true, round: 3 }));
  assert.equal(h.result.current.you?.item, true);
  assert.equal(h.result.current.you?.round, 3);
  h.unmount();
});

it("itemEvent: the latest item event naming this player as user or victim", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("you", youFor("p1"));
  const hit = itemEvent("e1", "p2", "p1");
  s.fire("item", hit);
  assert.equal(h.result.current.itemEvent, hit, "as victim");
  const used = itemEvent("e2", "p1", "p3", { kind: "swap", amount: 0 });
  s.fire("item", used);
  assert.equal(h.result.current.itemEvent, used, "as user");
  // An event between two others is not ours.
  s.fire("item", itemEvent("e3", "p4", "p5"));
  assert.equal(h.result.current.itemEvent, used);
  h.unmount();
});

it("itemEvent: the same event arriving twice keeps the first copy", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("you", youFor("p1"));
  const first = itemEvent("e1", "p2", "p1");
  s.fire("item", first);
  s.fire("item", { ...first });
  assert.equal(h.result.current.itemEvent, first);
  h.unmount();
});

it("itemEvent: ignored before the server has said who this player is", () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("item", itemEvent("e1", "p2", "p1"));
  assert.equal(h.result.current.itemEvent, null);
  h.unmount();
});

it("itemEvent starts clean with a new ticket", () => {
  let ticket = "T1";
  const h = renderHook(() => useLiveQuizPlayer(ticket));
  sockets[0].serverConnect();
  sockets[0].fire("you", youFor("p1"));
  sockets[0].fire("item", itemEvent("e1", "p2", "p1"));
  assert.notEqual(h.result.current.itemEvent, null);
  ticket = "T2";
  rerender?.();
  assert.equal(h.result.current.itemEvent, null);
  // The new ticket's player is someone else: the old id does not match.
  sockets[1].serverConnect();
  sockets[1].fire("item", itemEvent("e2", "p2", "p1"));
  assert.equal(h.result.current.itemEvent, null);
  h.unmount();
});

it("loadTargets: asks with item:targets and gives the list", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.loadTargets();
  assert.equal(s.emits.length, 1);
  assert.equal(s.emits[0].event, "item:targets");
  assert.deepEqual(s.emits[0].payload, {});
  assert.equal(await peek(p), "pending");
  const targets = [target("p2", 1), target("p3", 3)];
  s.ackLast({ ok: true, targets });
  assert.deepEqual(await p, targets);
  h.unmount();
});

it("loadTargets: null on a refusal, a timeout, or no connection", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  assert.equal(await h.result.current.loadTargets(), null, "not connected yet");
  assert.equal(s.emits.length, 0, "nothing buffered while offline");

  s.serverConnect();
  const refused = h.result.current.loadTargets();
  s.ackLast({ ok: false });
  assert.equal(await refused, null);

  const timedOut = h.result.current.loadTargets();
  s.emits[s.emits.length - 1].ack(new Error("operation has timed out"));
  assert.equal(await timedOut, null);

  const dropped = h.result.current.loadTargets();
  s.transportDrop();
  assert.equal(await dropped, null);
  h.unmount();
});

it("useItem: sends item:use once and gives the server's ack", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.useItem({ kind: "steal", targetId: "p2" });
  assert.equal(s.emits.length, 1);
  assert.equal(s.emits[0].event, "item:use");
  assert.deepEqual(s.emits[0].payload, { kind: "steal", targetId: "p2" });
  assert.equal(await peek(p), "pending");
  const after = youFor("p1", { item: false, gameScore: 1200 });
  const ack: LiveItemAck = { ok: true, event: itemEvent("e1", "p1", "p2"), you: after };
  s.ackLast(ack);
  assert.deepEqual(await p, ack);
  assert.equal(h.result.current.you, after, "the ack's you replaces the hook's");
  h.unmount();
});

it("useItem: an ok ack without you (older server) keeps the hook's you", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const mine = youFor("p1", { item: true });
  s.fire("you", mine);
  const p = h.result.current.useItem({ kind: "steal", targetId: "p2" });
  s.ackLast({ ok: true, event: itemEvent("e1", "p1", "p2") } as unknown as LiveItemAck);
  assert.equal((await p).ok, true);
  assert.equal(h.result.current.you, mine);
  h.unmount();
});

it("useItem: a refusal comes back as it is; busy is never re-sent by the hook", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const shielded = h.result.current.useItem({ kind: "swap", targetId: "p2" });
  s.ackLast({ ok: false, reason: "shielded" });
  assert.deepEqual(await shielded, { ok: false, reason: "shielded" });

  const busy = h.result.current.useItem({ kind: "meme", targetId: "p3" });
  s.ackLast({ ok: false, reason: "busy" });
  assert.deepEqual(await busy, { ok: false, reason: "busy" });
  mock.timers.tick(60_000);
  assert.equal(s.emits.length, 2, "no automatic re-send");
  h.unmount();
});

it("useItem: a timeout, a drop or no connection is busy, and nothing is re-sent on reconnect", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  assert.deepEqual(await h.result.current.useItem({ kind: "steal", targetId: "p2" }), {
    ok: false,
    reason: "busy",
  });
  assert.equal(s.emits.length, 0, "not connected: nothing sent");

  s.serverConnect();
  const timedOut = h.result.current.useItem({ kind: "steal", targetId: "p2" });
  s.emits[0].ack(new Error("operation has timed out"));
  assert.deepEqual(await timedOut, { ok: false, reason: "busy" });

  const dropped = h.result.current.useItem({ kind: "steal", targetId: "p2" });
  s.transportDrop();
  assert.deepEqual(await dropped, { ok: false, reason: "busy" });
  s.serverConnect();
  assert.equal(s.emits.length, 2, "the item is not sent again on reconnect");
  h.unmount();
});

// ------------------------------------------------- Play style: the own loop

function playTurn(round: number, extra: Partial<LivePlayTurn> = {}): LivePlayTurn {
  return {
    round,
    question: {
      index: round % 3,
      type: "SINGLE",
      prompt: "Q",
      attachment: null,
      choices: [{ text: "a", imageUrl: null }, { text: "b", imageUrl: null }],
      blankCount: 0,
      buttonsOk: true,
    },
    openedAt: 1_000,
    deadlineAt: 21_000,
    serverNow: 1_000,
    meme: null,
    ...extra,
  };
}

it("playNext: asks with play:next and gives the turn; the ack's you replaces the hook's", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("you", youFor("p1"));
  const p = h.result.current.playNext();
  assert.equal(s.emits.length, 1);
  assert.equal(s.emits[0].event, "play:next");
  assert.deepEqual(s.emits[0].payload, {});
  assert.equal(await peek(p), "pending");
  const you = youFor("p1", { round: 2, item: false });
  const ack: LivePlayNextAck = { ok: true, turn: playTurn(2), you };
  s.ackLast(ack);
  assert.deepEqual(await p, ack);
  assert.equal(h.result.current.you, you);
  h.unmount();
});

it("playNext: a refusal comes back as it is and keeps the hook's you", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const mine = youFor("p1");
  s.fire("you", mine);
  const p = h.result.current.playNext();
  s.ackLast({ ok: false, reason: "phase" });
  assert.deepEqual(await p, { ok: false, reason: "phase" });
  assert.equal(h.result.current.you, mine);
  h.unmount();
});

it("playNext: a timeout, a drop or no connection is busy, and nothing is re-sent on reconnect", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  assert.deepEqual(await h.result.current.playNext(), { ok: false, reason: "busy" });
  assert.equal(s.emits.length, 0, "not connected: nothing sent");

  s.serverConnect();
  const timedOut = h.result.current.playNext();
  s.emits[0].ack(new Error("operation has timed out"));
  assert.deepEqual(await timedOut, { ok: false, reason: "busy" });

  const dropped = h.result.current.playNext();
  s.transportDrop();
  assert.deepEqual(await dropped, { ok: false, reason: "busy" });
  s.serverConnect();
  assert.equal(s.emits.length, 2, "not sent again on reconnect");
  h.unmount();
});

it("playNext: kicked after a kick", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("kicked", {});
  assert.deepEqual(await h.result.current.playNext(), { ok: false, reason: "kicked" });
  h.unmount();
});

it("playAnswer: sends play:answer and gives the result; the ack's you replaces the hook's", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("you", youFor("p1"));
  const p = h.result.current.playAnswer({ round: 2, choices: [1] });
  assert.equal(s.emits.length, 1);
  assert.equal(s.emits[0].event, "play:answer");
  assert.deepEqual(s.emits[0].payload, { round: 2, choices: [1] });
  const you = youFor("p1", { round: 3, item: true, gameScore: 1900 });
  const ack: LivePlayAnswerAck = {
    ok: true,
    result: {
      round: 2,
      correct: true,
      fraction: 1,
      gamePoints: 900,
      basePoints: 600,
      speedPoints: 300,
      correctChoices: [1],
      acceptedAnswers: [],
      itemWon: true,
    },
    you,
  };
  s.ackLast(ack);
  assert.deepEqual(await p, ack);
  assert.equal(h.result.current.you, you);
  h.unmount();
});

it("playAnswer: a second send for the same round while the first is on its way waits for the same ack", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const first = h.result.current.playAnswer({ round: 2, choices: [1] });
  const second = h.result.current.playAnswer({ round: 2, choices: [0] });
  assert.equal(s.emits.length, 1, "sent once");
  s.ackLast({ ok: false, reason: "round" });
  assert.deepEqual(await first, { ok: false, reason: "round" });
  assert.deepEqual(await second, { ok: false, reason: "round" });
  // Settled: the same round can be sent again (the server decides).
  void h.result.current.playAnswer({ round: 2, timeout: true });
  assert.equal(s.emits.length, 2);
  h.unmount();
});

it("playAnswer: busy is never re-sent by the hook; a timeout, a drop or no connection is busy", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  assert.deepEqual(await h.result.current.playAnswer({ round: 0, timeout: true }), {
    ok: false,
    reason: "busy",
  });
  assert.equal(s.emits.length, 0);

  s.serverConnect();
  const busy = h.result.current.playAnswer({ round: 0, choices: [0] });
  s.ackLast({ ok: false, reason: "busy" });
  assert.deepEqual(await busy, { ok: false, reason: "busy" });
  mock.timers.tick(60_000);
  assert.equal(s.emits.length, 1, "no automatic re-send");

  const timedOut = h.result.current.playAnswer({ round: 0, choices: [0] });
  s.emits[1].ack(new Error("operation has timed out"));
  assert.deepEqual(await timedOut, { ok: false, reason: "busy" });

  const dropped = h.result.current.playAnswer({ round: 0, choices: [0] });
  s.transportDrop();
  assert.deepEqual(await dropped, { ok: false, reason: "busy" });
  s.serverConnect();
  assert.equal(s.emits.length, 3, "not sent again on reconnect");
  h.unmount();
});

it("playAnswer: kicked after a kick", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  s.fire("kicked", {});
  assert.deepEqual(await h.result.current.playAnswer({ round: 0, choices: [0] }), {
    ok: false,
    reason: "kicked",
  });
  h.unmount();
});

it("timeUp: sends play:time and gives the server's ok", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.timeUp();
  assert.equal(s.emits[0].event, "play:time");
  assert.deepEqual(s.emits[0].payload, {});
  s.ackLast({ ok: true });
  assert.equal(await p, true);

  const notYet = h.result.current.timeUp();
  s.ackLast({ ok: false });
  assert.equal(await notYet, false);
  h.unmount();
});

it("timeUp: false on a timeout or with no connection", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  assert.equal(await h.result.current.timeUp(), false);
  assert.equal(s.emits.length, 0);
  s.serverConnect();
  const timedOut = h.result.current.timeUp();
  s.emits[0].ack(new Error("operation has timed out"));
  assert.equal(await timedOut, false);
  h.unmount();
});

it("a you from an ack names this player for item events", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const p = h.result.current.playNext();
  s.ackLast({ ok: true, turn: playTurn(0), you: youFor("p1") });
  await p;
  const hit = itemEvent("e1", "p2", "p1");
  s.fire("item", hit);
  assert.equal(h.result.current.itemEvent, hit);
  h.unmount();
});

it("a late ack from the previous ticket's socket does not touch the new ticket's you", async () => {
  let ticket = "T1";
  const h = renderHook(() => useLiveQuizPlayer(ticket));
  sockets[0].serverConnect();
  const p = h.result.current.playNext();
  ticket = "T2";
  rerender?.();
  sockets[1].serverConnect();
  // The old socket was closed: its waiting ack fails as busy.
  assert.deepEqual(await p, { ok: false, reason: "busy" });
  assert.equal(h.result.current.you, null);
  h.unmount();
});

it("playNext and playAnswer: an ok ack without you (older server) keeps the hook's you", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  const mine = youFor("p1");
  s.fire("you", mine);
  const n = h.result.current.playNext();
  s.ackLast({ ok: true, turn: playTurn(0) });
  assert.equal((await n).ok, true);
  assert.equal(h.result.current.you, mine);
  const a = h.result.current.playAnswer({ round: 0, choices: [0] });
  s.ackLast({
    ok: true,
    result: { round: 0, correct: false, fraction: 0, gamePoints: 0, basePoints: 0, speedPoints: 0, correctChoices: [1], acceptedAnswers: [], itemWon: false },
  });
  assert.equal((await a).ok, true);
  assert.equal(h.result.current.you, mine);
  h.unmount();
});

it("playAnswer: a different round while one waits is sent on its own", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  s.serverConnect();
  void h.result.current.playAnswer({ round: 2, choices: [1] });
  void h.result.current.playAnswer({ round: 3, choices: [1] });
  assert.equal(s.emits.length, 2);
  h.unmount();
});

it("timeUp: needs a connection and sends nothing without one", async () => {
  const h = renderHook(() => useLiveQuizPlayer("T1"));
  const s = sockets[0];
  assert.equal(await h.result.current.timeUp(), false);
  assert.equal(s.emits.length, 0);
  h.unmount();
});
