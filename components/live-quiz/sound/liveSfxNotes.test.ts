import test from "node:test";
import assert from "node:assert/strict";
import { createPhoneSfx, type PhoneSound } from "./liveSfx";

// A recording fake: every oscillator logs its start frequency, wave and time.
function recorder(opts: { throwOnOsc?: boolean; state?: string } = {}) {
  const notes: { freq: number; type: string; at: number }[] = [];
  const log = { contexts: 0, resumed: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const make = () => {
    log.contexts += 1;
    return {
      currentTime: 10,
      state: opts.state ?? "suspended",
      destination: {},
      resume() {
        log.resumed += 1;
      },
      close() {},
      createGain: () => ({ connect() {}, gain: param() }),
      createOscillator() {
        if (opts.throwOnOsc) throw new Error("boom");
        const note = { freq: 0, type: "", at: 0 };
        notes.push(note);
        return {
          connect() {},
          set type(v: string) {
            note.type = v;
          },
          frequency: {
            ...param(),
            setValueAtTime(f: number) {
              note.freq = f;
            },
          },
          start(t: number) {
            note.at = t;
          },
          stop() {},
        };
      },
    };
  };
  return { make, notes, log };
}

function play(s: PhoneSound, opts?: Parameters<typeof recorder>[0]) {
  const r = recorder(opts);
  const sfx = createPhoneSfx(r.make as never);
  sfx.unlock();
  sfx.play(s);
  return r;
}

test("each sound uses the teacher's notes", () => {
  assert.deepEqual(play("tap").notes.map((n) => n.freq), [300]);
  assert.deepEqual(play("wrong").notes.map((n) => n.freq), [220]);
  assert.deepEqual(play("go").notes.map((n) => n.freq), [990, 1320]);
  const right = play("right").notes;
  assert.deepEqual(right.map((n) => n.freq), [523, 659, 784, 1047]);
  assert.ok(right.every((n) => n.type === "triangle"));
  // Notes are staggered 70 ms apart, starting now (currentTime 10).
  assert.deepEqual(right.map((n) => Math.round((n.at - 10) * 1000)), [0, 70, 140, 210]);
});

test("unlock twice makes one context; unlock after close makes none", () => {
  const r = recorder();
  const sfx = createPhoneSfx(r.make as never);
  sfx.unlock();
  sfx.unlock();
  assert.equal(r.log.contexts, 1);
  sfx.close();
  sfx.unlock();
  assert.equal(r.log.contexts, 1);
});

test("a context factory that throws leaves the phone silent, not broken", () => {
  const sfx = createPhoneSfx(() => {
    throw new Error("no audio");
  });
  assert.doesNotThrow(() => sfx.unlock());
  assert.doesNotThrow(() => sfx.play("right"));
});

test("a failing oscillator does not throw out of play", () => {
  assert.doesNotThrow(() => play("go", { throwOnOsc: true }));
});

test("play resumes a context the phone suspended (lock screen)", () => {
  const r = recorder({ state: "suspended" });
  const sfx = createPhoneSfx(r.make as never);
  sfx.unlock();
  const before = r.log.resumed;
  sfx.play("tap");
  assert.equal(r.log.resumed, before + 1);
});

test("mute set before unlock still holds after unlock", () => {
  const r = recorder();
  const sfx = createPhoneSfx(r.make as never);
  sfx.setMuted(true);
  sfx.unlock();
  sfx.play("right");
  assert.equal(r.notes.length, 0);
});
