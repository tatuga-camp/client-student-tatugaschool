import test from "node:test";
import assert from "node:assert/strict";
import { createPhoneSfx } from "./liveSfx";

function fakeContext() {
  const log = { oscillators: 0, closed: false, resumed: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const node = () => ({ connect() {} });
  const ctx = {
    currentTime: 0,
    state: "suspended",
    destination: {},
    resume() {
      log.resumed += 1;
      return Promise.resolve();
    },
    close() {
      log.closed = true;
      return Promise.resolve();
    },
    createGain: () => ({ ...node(), gain: param() }),
    createOscillator() {
      log.oscillators += 1;
      return {
        ...node(),
        type: "sine",
        frequency: param(),
        start() {},
        stop() {},
      };
    },
  };
  return { ctx, log };
}

test("play before unlock, with no AudioContext, does not throw", () => {
  const sfx = createPhoneSfx(() => null);
  assert.doesNotThrow(() => sfx.play("tap"));
  assert.doesNotThrow(() => sfx.unlock());
  assert.doesNotThrow(() => sfx.play("right"));
  assert.doesNotThrow(() => sfx.close());
});

test("play before unlock makes no sound", () => {
  const { ctx, log } = fakeContext();
  const sfx = createPhoneSfx(() => ctx as never);
  sfx.play("tap");
  assert.equal(log.oscillators, 0);
});

test("after unlock each sound plays its notes", () => {
  const { ctx, log } = fakeContext();
  const sfx = createPhoneSfx(() => ctx as never);
  sfx.unlock();
  assert.equal(log.resumed, 1);
  sfx.play("tap");
  assert.equal(log.oscillators, 1);
  sfx.play("wrong");
  assert.equal(log.oscillators, 2);
  sfx.play("right");
  assert.equal(log.oscillators, 6);
});

test("muted creates no oscillator, unmuting brings sound back", () => {
  const { ctx, log } = fakeContext();
  const sfx = createPhoneSfx(() => ctx as never);
  sfx.unlock();
  sfx.setMuted(true);
  sfx.play("tap");
  sfx.play("right");
  assert.equal(log.oscillators, 0);
  sfx.setMuted(false);
  sfx.play("tap");
  assert.equal(log.oscillators, 1);
});

test("close closes the context and later plays are silent", () => {
  const { ctx, log } = fakeContext();
  const sfx = createPhoneSfx(() => ctx as never);
  sfx.unlock();
  sfx.close();
  assert.equal(log.closed, true);
  sfx.play("tap");
  assert.equal(log.oscillators, 0);
});

test("play resumes a context iOS left interrupted, and running() reports it", () => {
  const { ctx, log } = fakeContext();
  const sfx = createPhoneSfx(() => ctx as never);
  assert.equal(sfx.running(), false);
  sfx.unlock();
  ctx.state = "running";
  assert.equal(sfx.running(), true);
  const before = log.resumed;
  sfx.play("tap");
  assert.equal(log.resumed, before, "a running context is not resumed again");
  ctx.state = "interrupted";
  assert.equal(sfx.running(), false);
  sfx.play("tap");
  assert.equal(log.resumed, before + 1);
});

test("the item sounds each play notes", () => {
  const { ctx, log } = fakeContext();
  const sfx = createPhoneSfx(() => ctx as never);
  sfx.unlock();
  for (const s of ["item", "used", "pranked"] as const) {
    const before = log.oscillators;
    sfx.play(s);
    assert.ok(log.oscillators > before, `${s} makes sound`);
  }
});

test("the item sounds are silent when muted", () => {
  const { ctx, log } = fakeContext();
  const sfx = createPhoneSfx(() => ctx as never);
  sfx.unlock();
  sfx.setMuted(true);
  sfx.play("item");
  sfx.play("used");
  sfx.play("pranked");
  assert.equal(log.oscillators, 0);
});
