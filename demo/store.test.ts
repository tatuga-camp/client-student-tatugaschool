import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_CLASS_CODE, DEMO_TOPIC_IDS, enterDemo, exitDemo } from "./mode";
import {
  pickNameUrl,
  sampleAssignmentUrl,
  sampleSubjectOf,
  sampleSubjectUrl,
  seedSampleSubject,
  signInSample,
  signedInStudent,
  signedInStudentOnSubject,
} from "./seeds/sampleSubject";
import {
  DEMO_STORE_VERSION,
  demoPathIds,
  emptyDemoLists,
  isDemoStorePersistent,
  loadDemoStore,
  parseDemoStore,
  peekDemoStore,
  resetDemoStore,
  saveDemoStore,
  subscribeDemoStore,
} from "./store";
import { TestWindow, installTestWindow, removeTestWindow } from "./testWindow";

const MONGO_ID = /^[0-9a-f]{24}$/;
let win: TestWindow;

beforeEach(() => {
  win = installTestWindow();
});

afterEach(() => {
  exitDemo();
  removeTestWindow();
});

test("the sample subject: one class of 10, one subject with the demo code, nobody signed in", () => {
  for (const language of ["en", "th"] as const) {
    const store = seedSampleSubject("what-students-see", language);
    assert.equal(store.version, DEMO_STORE_VERSION);
    assert.equal(store.language, language);
    assert.equal(store.signedInStudentId, null);
    const sample = sampleSubjectOf(store);
    assert.equal(sample.subject.code, DEMO_CLASS_CODE);
    assert.equal(
      sample.subject.title,
      language === "th" ? "วิทยาศาสตร์" : "Science",
    );
    assert.deepEqual(
      sample.students.map((student) => student.number),
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
    );
    assert.deepEqual(
      sample.studentOnSubjects.map((row) => row.studentId),
      sample.students.map((student) => student.id),
    );
    assert.ok(sample.studentOnSubjects.every((row) => row.isActive));
    assert.equal(sample.teacher?.subjectId, sample.subject.id);
    assert.equal(sample.attendanceTable?.statusLists.length, 5);
    assert.equal(store.grades[0].gradeRules.length, 8);
    assert.equal(store.scoreOnSubjects.length, 5);
    // Students are allowed to see everything the Progress tab can show.
    assert.equal(sample.subject.allowStudentViewAttendance, true);
    assert.equal(sample.subject.allowStudentViewOverallScore, true);
    assert.equal(sample.subject.isAchieved, false);
    // No password anywhere: picking a name is all it takes.
    assert.equal(JSON.stringify(store).includes("password"), false);
    // Every id is a Mongo id and every record belongs to the one school.
    const text = JSON.stringify(store);
    for (const match of text.matchAll(/"(?:id|[a-zA-Z]+Id)":"([^"]*)"/g)) {
      assert.match(match[1], MONGO_ID, match[0]);
    }
    assert.ok(
      store.students.every((student) => student.schoolId === store.schoolId),
    );
    // What the API would send: plain JSON, the same after a round trip.
    assert.deepEqual(JSON.parse(text), store);
  }
});

test("Thai seeds use Thai names, English seeds English ones", () => {
  assert.equal(
    sampleSubjectOf(seedSampleSubject("hand-in-work", "en")).students[0]
      .firstName,
    "Liam",
  );
  assert.match(
    sampleSubjectOf(seedSampleSubject("hand-in-work", "th")).students[0]
      .firstName,
    /[฀-๿]/,
  );
});

test("the sample's helpers: sign-in and the pages a topic starts on", () => {
  const store = seedSampleSubject("hand-in-work", "en");
  assert.equal(signedInStudent(store), null);
  assert.equal(signedInStudentOnSubject(store), null);
  const student = signInSample(store, 3);
  assert.equal(student.number, "3");
  assert.equal(signedInStudent(store)?.id, student.id);
  assert.equal(signedInStudentOnSubject(store)?.studentId, student.id);
  assert.throws(() => signInSample(store, 11));
  const id = store.subjects[0].id;
  assert.equal(sampleSubjectUrl(store), `/subject/${id}`);
  assert.equal(
    sampleSubjectUrl(store, "classwork"),
    `/subject/${id}?tab=classwork`,
  );
  assert.equal(
    sampleAssignmentUrl(store, "abc"),
    `/subject/${id}/assignment/abc`,
  );
  assert.equal(pickNameUrl(), `/?subject_code=${DEMO_CLASS_CODE}`);
  store.subjects = [];
  assert.equal(sampleSubjectUrl(store), "/welcome");
  assert.throws(() => sampleSubjectOf(store));
});

test("every topic seeds a store of its own, kept under demo:<topic>", () => {
  for (const topic of DEMO_TOPIC_IDS) {
    enterDemo(topic, "en");
    assert.equal(peekDemoStore(topic), null);
    const store = loadDemoStore(topic);
    assert.equal(store.topic, topic);
    assert.ok(win.localStorage.map.has(`demo:${topic}`));
    // Loading again gives the same sample, as a separate copy.
    const again = loadDemoStore(topic);
    assert.deepEqual(again, store);
    assert.notEqual(again, store);
    assert.equal(isDemoStorePersistent(), true);
  }
  assert.notEqual(
    loadDemoStore("what-students-see").subjects[0].id,
    loadDemoStore("hand-in-work").subjects[0].id,
  );
});

test("the seed follows the demo language", () => {
  enterDemo("what-students-see", "th");
  assert.equal(loadDemoStore("what-students-see").language, "th");
});

test("save tells subscribers; a change is not kept until saved", () => {
  enterDemo("hand-in-work", "en");
  const store = loadDemoStore("hand-in-work");
  let calls = 0;
  const unsubscribe = subscribeDemoStore(() => {
    calls += 1;
  });
  store.seenGuides.push("tab-classwork");
  assert.deepEqual(loadDemoStore("hand-in-work").seenGuides, []);
  saveDemoStore(store);
  assert.equal(calls, 1);
  assert.deepEqual(loadDemoStore("hand-in-work").seenGuides, ["tab-classwork"]);
  unsubscribe();
  saveDemoStore(store);
  assert.equal(calls, 1);
});

test("Start over: a fresh sample with new ids; the old ids are remembered as retired", () => {
  enterDemo("hand-in-work", "en");
  const first = loadDemoStore("hand-in-work");
  first.seenGuides.push("x");
  saveDemoStore(first);
  const second = resetDemoStore("hand-in-work");
  assert.notEqual(second.subjects[0].id, first.subjects[0].id);
  assert.deepEqual(second.seenGuides, []);
  for (const id of demoPathIds(first)) {
    assert.ok(second.retiredIds?.includes(id));
  }
  assert.deepEqual(loadDemoStore("hand-in-work"), second);
});

test("parseDemoStore: outdated, foreign or damaged stores are thrown away", () => {
  const good = seedSampleSubject("hand-in-work", "en");
  const parse = (value: unknown) =>
    parseDemoStore(JSON.stringify(value), "hand-in-work");
  assert.deepEqual(parse(good), good);
  assert.equal(parseDemoStore("{not json", "hand-in-work"), null);
  assert.equal(parse(null), null);
  assert.equal(parse({ ...good, version: DEMO_STORE_VERSION + 1 }), null);
  assert.equal(parse({ ...good, topic: "what-students-see" }), null);
  assert.equal(parse({ ...good, language: "fr" }), null);
  assert.equal(parse({ ...good, schoolId: 1 }), null);
  assert.equal(parse({ ...good, students: "none" }), null);
  assert.equal(parse({ ...good, assignments: [{ title: "no id" }] }), null);
  const { announcements: _dropped, ...withoutList } = good;
  assert.equal(parse(withoutList), null);
  // Repaired rather than thrown away.
  assert.deepEqual(parse({ ...good, seenGuides: "x" })?.seenGuides, []);
  assert.equal(
    parse({ ...good, signedInStudentId: "nobody" })?.signedInStudentId,
    null,
  );
  assert.equal(parse({ ...good, retiredIds: [1] })?.retiredIds, undefined);
});

test("a damaged stored store is replaced by a fresh seed", () => {
  enterDemo("hand-in-work", "en");
  win.localStorage.setItem("demo:hand-in-work", "{broken");
  const store = loadDemoStore("hand-in-work");
  assert.equal(store.topic, "hand-in-work");
  assert.deepEqual(loadDemoStore("hand-in-work"), store);
});

test("a full localStorage: the store lives in memory and says so", () => {
  enterDemo("hand-in-work", "en");
  win.localStorage.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  const store = loadDemoStore("hand-in-work");
  store.seenGuides.push("kept-in-memory");
  saveDemoStore(store);
  assert.deepEqual(loadDemoStore("hand-in-work").seenGuides, [
    "kept-in-memory",
  ]);
  assert.equal(isDemoStorePersistent(), false);
  // A copy rides in sessionStorage, so a reload of this tab finds it.
  assert.ok(win.sessionStorage.map.has("demo:hand-in-work"));
});

test("emptyDemoLists: every list starts empty", () => {
  const lists = emptyDemoLists();
  assert.ok(
    Object.values(lists).every(
      (list) => Array.isArray(list) && list.length === 0,
    ),
  );
  assert.ok(Object.keys(lists).length >= 19);
});
