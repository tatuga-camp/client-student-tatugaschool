import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_CLASS_CODE } from "./mode";
import {
  demoLoadCheck,
  demoPathCheck,
  demoTopicForPath,
  isDemoCodePath,
  isStaleRestoredPage,
} from "./reentry";

const SUBJECT = "a".repeat(24);
const STUDENT = "b".repeat(24);
const ASSIGNMENT = "c".repeat(24);
const OLD = "d".repeat(24);
const REAL = "e".repeat(24);

const store = {
  language: "th",
  subjects: [{ id: SUBJECT }],
  students: [{ id: STUDENT }],
  assignments: [{ id: ASSIGNMENT }],
  retiredIds: [OLD],
};

const storage = (topics: Record<string, unknown>) => (key: string) => {
  const topic = key.replace(/^demo:/, "");
  return topic in topics ? JSON.stringify(topics[topic]) : null;
};

test("isDemoCodePath: only the pick-your-name page of the demo's own code", () => {
  assert.equal(isDemoCodePath(`/?subject_code=${DEMO_CLASS_CODE}`), true);
  assert.equal(isDemoCodePath("/?subject_code=TATUGA&announcement_id=x"), true);
  assert.equal(isDemoCodePath("/?subject_code=a1b2c3"), false);
  assert.equal(isDemoCodePath("/"), false);
  assert.equal(
    isDemoCodePath(`/welcome?subject_code=${DEMO_CLASS_CODE}`),
    false,
  );
});

test("demoPathCheck: demo pages stay", () => {
  for (const path of [
    `/subject/${SUBJECT}`,
    `/subject/${SUBJECT}?tab=classwork`,
    `/subject/${SUBJECT}/assignment/${ASSIGNMENT}`,
    `/student/${STUDENT}`,
    "/demo/hand-in-work",
    "/demo/exit?to=sign-up",
  ]) {
    assert.equal(demoPathCheck(path, store, false), "stay", path);
  }
});

test("demoPathCheck: the welcome and pick-your-name pages belong to topics that run through them", () => {
  assert.equal(demoPathCheck("/welcome", store, true), "stay");
  assert.equal(
    demoPathCheck(`/?subject_code=${DEMO_CLASS_CODE}`, store, true),
    "stay",
  );
  // No code: the server redirects to the welcome page.
  assert.equal(demoPathCheck("/", store, true), "stay");
  // A real class code is the real app, in any topic.
  assert.equal(demoPathCheck("/?subject_code=a1b2c3", store, true), "leave");
  // In every other topic they end the demo.
  assert.equal(demoPathCheck("/welcome", store, false), "leave");
  assert.equal(demoPathCheck("/", store, false), "leave");
  assert.equal(
    demoPathCheck(`/?subject_code=${DEMO_CLASS_CODE}`, store, false),
    "leave",
  );
});

test("demoPathCheck: real pages leave, retired ones restart", () => {
  assert.equal(demoPathCheck(`/subject/${REAL}`, store, true), "leave");
  assert.equal(
    demoPathCheck(`/qr-code-attendance/${REAL}`, store, true),
    "leave",
  );
  assert.equal(demoPathCheck(`/word-cloud/${REAL}`, store, false), "leave");
  assert.equal(demoPathCheck(`/subject/${OLD}`, store, true), "restart");
  // The store was kept in memory only and is gone.
  assert.equal(demoPathCheck(`/subject/${SUBJECT}`, null, true), "restart");
  // The demo's subject with an assignment the demo does not have: one known
  // id is enough to stay (the page shows the app's own "not found").
  assert.equal(
    demoPathCheck(`/subject/${SUBJECT}/assignment/${REAL}`, store, true),
    "stay",
  );
});

test("demoPathCheck: pages that are not a subject's or a student's are the real app's", () => {
  const token = "0123456789abcdef".repeat(2);
  for (const path of [
    // Public share links: 32-hex tokens, filled in by the server.
    `/progress/${token}`,
    `/word-cloud/results/${token}`,
    `/word-cloud/set/${REAL}`,
    // Even when an id happens to be the demo's.
    `/word-cloud/${SUBJECT}`,
    `/qr-code-attendance/${SUBJECT}`,
    `/progress/${SUBJECT}`,
    // No id at all.
    "/subject/not-an-id",
    "/student",
    "/nowhere",
    "//evil.example/x",
  ]) {
    for (const usesWelcome of [true, false]) {
      assert.equal(demoPathCheck(path, store, usesWelcome), "leave", path);
      assert.equal(demoPathCheck(path, null, usesWelcome), "leave", path);
    }
  }
});

test("demoTopicForPath: finds the topic whose stored demo owns the page", () => {
  const getItem = storage({ "hand-in-work": store });
  assert.deepEqual(demoTopicForPath(`/subject/${SUBJECT}?tab=me`, getItem), {
    topic: "hand-in-work",
    language: "th",
  });
  assert.deepEqual(demoTopicForPath(`/subject/${OLD}`, getItem), {
    topic: "hand-in-work",
    language: "th",
  });
  assert.equal(demoTopicForPath(`/subject/${REAL}`, getItem), null);
  assert.equal(demoTopicForPath("/welcome", getItem), null);
  // The demo's code page belongs to a welcome topic that has a store, only.
  assert.equal(
    demoTopicForPath(`/?subject_code=${DEMO_CLASS_CODE}`, getItem),
    null,
  );
  assert.deepEqual(
    demoTopicForPath(
      `/?subject_code=${DEMO_CLASS_CODE}`,
      storage({ "what-students-see": { ...store, language: "en" } }),
    ),
    { topic: "what-students-see", language: "en" },
  );
});

test("demoTopicForPath: damaged or unreadable storage is nobody's", () => {
  assert.equal(
    demoTopicForPath(`/subject/${SUBJECT}`, () => "{not json"),
    null,
  );
  assert.equal(
    demoTopicForPath(`/subject/${SUBJECT}`, () => {
      throw new Error("blocked");
    }),
    null,
  );
  assert.equal(
    demoTopicForPath(`/subject/${SUBJECT}`, () => "null"),
    null,
  );
});

test("demoLoadCheck: another topic's page switches the tab over instead of leaving", () => {
  const other = { ...store, subjects: [{ id: REAL }] };
  const getItem = storage({
    "hand-in-work": store,
    "what-students-see": other,
  });
  assert.deepEqual(
    demoLoadCheck(`/subject/${SUBJECT}`, "hand-in-work", store, getItem),
    {
      action: "stay",
    },
  );
  assert.deepEqual(
    demoLoadCheck(`/subject/${REAL}`, "hand-in-work", store, getItem),
    {
      action: "switch",
      topic: "what-students-see",
      language: "th",
    },
  );
  // The welcome page in hand-in-work: nobody's page, the demo ends.
  assert.deepEqual(demoLoadCheck("/welcome", "hand-in-work", store, getItem), {
    action: "leave",
  });
  // The demo's code page in hand-in-work goes over to the topic it belongs to.
  assert.deepEqual(
    demoLoadCheck(
      `/?subject_code=${DEMO_CLASS_CODE}`,
      "hand-in-work",
      store,
      getItem,
    ),
    { action: "switch", topic: "what-students-see", language: "th" },
  );
  // Never "switch" to the tab's own topic (it would reload for ever).
  assert.deepEqual(
    demoLoadCheck(`/subject/${REAL}`, "what-students-see", store, getItem),
    { action: "leave" },
  );
});

test("isStaleRestoredPage: a restored page that no longer matches the tab is reloaded", () => {
  const peek = () => store;
  assert.equal(
    isStaleRestoredPage(false, "hand-in-work", null, "/welcome", peek),
    false,
  );
  // Restored after Exit.
  assert.equal(
    isStaleRestoredPage(
      true,
      "hand-in-work",
      null,
      `/subject/${SUBJECT}`,
      peek,
    ),
    true,
  );
  // Restored inside the demo, still a demo page.
  assert.equal(
    isStaleRestoredPage(
      true,
      "hand-in-work",
      "hand-in-work",
      `/subject/${SUBJECT}`,
      peek,
    ),
    false,
  );
  // Restored after Start over replaced the sample.
  assert.equal(
    isStaleRestoredPage(
      true,
      "hand-in-work",
      "hand-in-work",
      `/subject/${OLD}`,
      peek,
    ),
    true,
  );
  // A real page restored in a real tab.
  assert.equal(isStaleRestoredPage(true, null, null, "/welcome", peek), false);
});
