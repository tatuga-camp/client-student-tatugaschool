import test from "node:test";
import assert from "node:assert/strict";
import {
  browserToken,
  cleanNickname,
  createAutoJoinGate,
  kickedKey,
  markKicked,
  NICKNAME_MAX,
  nicknameHasLetter,
  nicknameLength,
  nicknameOk,
  readLiveKey,
  ticketKey,
  wasKicked,
} from "./liveKey";

const TOKEN = "0123456789abcdef0123456789ABCDEF";

test("readLiveKey reads a 6-digit code, spaces allowed", () => {
  assert.deepEqual(readLiveKey("482 913"), { code: "482913" });
  assert.deepEqual(readLiveKey("482913"), { code: "482913" });
  assert.deepEqual(readLiveKey(" 48 29 13 "), { code: "482913" });
});

test("readLiveKey reads a 32-hex token", () => {
  assert.deepEqual(readLiveKey(TOKEN), { token: TOKEN.toLowerCase() });
});

test("readLiveKey refuses anything else", () => {
  assert.equal(readLiveKey("12345"), null);
  assert.equal(readLiveKey("1234567"), null);
  assert.equal(readLiveKey(""), null);
  assert.equal(readLiveKey(undefined), null);
  assert.equal(readLiveKey("abc"), null);
  assert.equal(readLiveKey(TOKEN.slice(1)), null);
  assert.equal(readLiveKey(TOKEN.slice(0, 31) + "g"), null);
});

test("nicknameOk takes 2 to 20 characters after trimming", () => {
  assert.equal(nicknameOk(""), false);
  assert.equal(nicknameOk("a"), false);
  assert.equal(nicknameOk("  a  "), false);
  assert.equal(nicknameOk("ab"), true);
  assert.equal(nicknameOk("a".repeat(20)), true);
  assert.equal(nicknameOk("a".repeat(21)), false);
  assert.equal(nicknameOk(" " + "a".repeat(20) + " "), true);
});

test("nicknameOk counts Thai and emoji by code point, like the server", () => {
  assert.equal(nicknameLength("นิดา"), 4);
  assert.equal(nicknameOk("นิดา"), true);
  assert.equal(nicknameLength("😀"), 1);
  assert.equal(nicknameOk("ก".repeat(20)), true);
  assert.equal(nicknameOk("ก".repeat(21)), false);
});

test("readLiveKey reads a key with a non-breaking space or tab", () => {
  assert.deepEqual(readLiveKey("482 913"), { code: "482913" });
  assert.deepEqual(readLiveKey("482\t913"), { code: "482913" });
  assert.equal(readLiveKey("482-913"), null);
});

test("ticketKey is one sessionStorage key per game key", () => {
  assert.equal(ticketKey("482913"), ticketKey("482913"));
  assert.notEqual(ticketKey("482913"), ticketKey("482914"));
});

function withSessionStorage(run: (store: Map<string, string>) => void) {
  const store = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
  try {
    run(store);
  } finally {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  }
}

test("the auto-join gate opens once per page visit", () => {
  withSessionStorage(() => {
    const claim = createAutoJoinGate("482913");
    assert.equal(claim(), true);
    // A refused ticket sends the page back to joining: no second auto-join.
    assert.equal(claim(), false);
    assert.equal(claim(), false);
  });
});

test("a kicked tab never auto-joins that game again", () => {
  withSessionStorage((store) => {
    assert.equal(wasKicked("482913"), false);
    markKicked("482913");
    assert.equal(store.get(kickedKey("482913")), "1");
    assert.equal(wasKicked("482913"), true);
    assert.equal(createAutoJoinGate("482913")(), false);
    assert.equal(createAutoJoinGate("482914")(), true);
  });
});

test("browserToken is created once and kept in localStorage", () => {
  const store = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
  try {
    const first = browserToken();
    assert.ok(first.length >= 16);
    assert.equal(store.get("live-quiz:browser"), first);
    assert.equal(browserToken(), first);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test("nicknameOk wants a letter or digit, like the server", () => {
  assert.equal(nicknameOk("😀😀"), false);
  assert.equal(nicknameOk("!!"), false);
  assert.equal(nicknameOk("  ..  "), false);
  assert.equal(nicknameOk("😀a"), true);
  assert.equal(nicknameOk("๑๒"), true);
  assert.equal(nicknameOk("42"), true);
  assert.equal(nicknameHasLetter("นิดา"), true);
  assert.equal(nicknameHasLetter("😀!"), false);
});

test("nicknameLength collapses inner spaces, like the server", () => {
  assert.equal(nicknameLength("a     b"), 3);
  assert.equal(nicknameOk("a" + " ".repeat(30) + "b"), true);
});

test("cleanNickname is the string the join form sends: what nicknameOk measured", () => {
  const typed = "  Nida" + " ".repeat(250) + "Lee\t ";
  assert.equal(nicknameOk(typed), true);
  const sent = cleanNickname(typed);
  assert.equal(sent, "Nida Lee");
  // The server refuses more than 200 characters; an accepted name never gets near it.
  assert.ok(Array.from(sent).length <= NICKNAME_MAX);
  assert.equal(Array.from(sent).length, nicknameLength(typed));
});
