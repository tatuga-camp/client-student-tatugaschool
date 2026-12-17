// Keep the react-query barrel first: it loads services/auth before
// services/apiService (the auth <-> apiService cycle).
import "../../react-query";
import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JoinFailed, noRosterMessage } from "./LiveJoin";

const noop = () => {};
const liveKey = { code: "123456" };

test("JoinFailed: a public game offers the nickname form under the error", () => {
  const html = renderToStaticMarkup(
    h(JoinFailed, {
      text: "Could not join. Try again",
      action: h("button", null, "Try again"),
      guest: { liveKey, onJoined: noop },
      lang: "en",
    }),
  );
  assert.match(html, /role="alert"[^>]*>Could not join\. Try again</);
  assert.match(html, />Try again</);
  assert.match(html, /Or play as a guest/);
  assert.match(html, /Pick a nickname/);
  assert.match(html, /aria-label="Nickname"/);
});

test("JoinFailed: a class game shows the error and its action only", () => {
  const html = renderToStaticMarkup(
    h(JoinFailed, {
      text: "เกมนี้เป็นของห้องเรียนอื่น",
      action: h("a", null, "sign in"),
      guest: null,
      lang: "th",
    }),
  );
  assert.match(html, /เกมนี้เป็นของห้องเรียนอื่น/);
  assert.doesNotMatch(html, /<input/);
  assert.doesNotMatch(html, /เล่นแบบผู้เยี่ยมชม/);
});

test("JoinFailed: the guest line reads in Thai", () => {
  const html = renderToStaticMarkup(
    h(JoinFailed, {
      text: "x",
      action: null,
      guest: { liveKey, onJoined: noop },
      lang: "th",
    }),
  );
  assert.match(html, /เล่นแบบผู้เยี่ยมชม/);
  assert.match(html, /ตั้งชื่อเล่นของคุณ/);
});

test("noRosterMessage: a scanned QR code does not ask the student to scan again", () => {
  const token = { token: "0123456789abcdef0123456789abcdef" };
  assert.equal(
    noRosterMessage(token, "en"),
    "Sign in to your class first, then scan the QR code again",
  );
  assert.doesNotMatch(noRosterMessage(token, "th"), /^สแกน/);
  assert.match(noRosterMessage({ code: "123456" }, "en"), /^Scan the QR code/);
});
