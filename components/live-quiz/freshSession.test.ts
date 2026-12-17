import test from "node:test";
import assert from "node:assert/strict";
import { freshSession, LIVE_SIGNED_OUT, type FreshSessionDeps } from "./freshSession";
import { liveErrorCode } from "./joinError";

function deps(extra: Partial<FreshSessionDeps> = {}) {
  const log: string[] = [];
  const d: FreshSessionDeps = {
    refreshToken: "R1",
    refresh: async (rt) => {
      log.push(`refresh:${rt}`);
      return { accessToken: "A2" };
    },
    saveAccessToken: (a) => log.push(`save:${a}`),
    signOut: () => log.push("signOut"),
    isRateLimit: (e) => (e as { statusCode?: number })?.statusCode === 429,
    ...extra,
  };
  return { d, log };
}

test("freshSession: a good refresh token saves a new access token", async () => {
  const { d, log } = deps();
  await freshSession(d);
  assert.deepEqual(log, ["refresh:R1", "save:A2"]);
});

test("freshSession: a refused refresh token signs out and throws LIVE_SIGNED_OUT", async () => {
  const { d, log } = deps({
    refresh: async () => {
      throw { statusCode: 400, message: "Refresh token is Expired or Invalid" };
    },
  });
  await assert.rejects(freshSession(d), (e: unknown) => liveErrorCode(e) === LIVE_SIGNED_OUT);
  assert.deepEqual(log, ["signOut"]);
});

test("freshSession: no refresh token at all reads as signed out", async () => {
  const { d, log } = deps({ refreshToken: null });
  await assert.rejects(freshSession(d), (e: unknown) => liveErrorCode(e) === LIVE_SIGNED_OUT);
  assert.deepEqual(log, ["signOut"]);
});

test("freshSession: a rate-limited refresh keeps the session and passes the error on", async () => {
  const limited = { statusCode: 429, retryAfter: 30 };
  const { d, log } = deps({
    refresh: async () => {
      throw limited;
    },
  });
  await assert.rejects(freshSession(d), (e: unknown) => e === limited);
  assert.deepEqual(log, []);
});
