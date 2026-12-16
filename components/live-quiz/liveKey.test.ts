import test from "node:test";
import assert from "node:assert/strict";
import { browserToken, readLiveKey, ticketKey } from "./liveKey";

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

test("ticketKey is one sessionStorage key per game key", () => {
  assert.equal(ticketKey("482913"), ticketKey("482913"));
  assert.notEqual(ticketKey("482913"), ticketKey("482914"));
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
