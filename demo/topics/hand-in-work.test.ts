// Tests of topic "hand-in-work": the seed, every step's done-rule, the
// panel action and every handler the topic registers.

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { handInWorkLanguage } from "../../data/languages/demo/hand-in-work";
import type {
  CommentOnAssignment,
  FileOnStudentOnAssignment,
  StudentOnAssignment,
} from "../../interfaces";
import { DemoRoute, guideProgress, markGuideSeen, stepTargets } from "../guide";
import { DEMO_TOPIC_IDS, enterDemo, exitDemo } from "../mode";
import { sampleSubjectOf, sampleAssignmentUrl } from "../seeds/sampleSubject";
import { HOMEWORK_MAX_SCORE, seedHandInWork } from "../seeds/hand-in-work";
import { TEACHER_REVIEW_PATH } from "../server/handlers/topics/hand-in-work";
import { DemoMethod, handleDemoRequest } from "../server/router";
import {
  DemoStore,
  loadDemoStore,
  resetDemoStore,
  saveDemoStore,
} from "../store";
import { installTestWindow, removeTestWindow } from "../testWindow";
import {
  GUIDE,
  hasAnswer,
  homeworkOf,
  homeworkWorkOf,
  isGraded,
  isTurnedIn,
} from "./hand-in-work";
import { demoStartUrl, getTopic } from "./index";

const TOPIC = "hand-in-work";
const topic = getTopic(TOPIC);

beforeEach(() => {
  installTestWindow();
  enterDemo(TOPIC, "en");
  resetDemoStore(TOPIC);
});

afterEach(() => {
  exitDemo();
  removeTestWindow();
});

function call(method: DemoMethod, path: string, body: unknown = undefined) {
  return handleDemoRequest({ method, path, query: {}, body });
}

function work(store = loadDemoStore(TOPIC)): StudentOnAssignment {
  const row = homeworkWorkOf(store);
  assert.ok(row, "the signed-in student has work on Homework 1");
  return row;
}

function subjectRoute(store: DemoStore): DemoRoute {
  return {
    pathname: "/subject/[subjectId]",
    query: { subjectId: store.subjects[0].id },
  };
}

function homeworkRoute(store: DemoStore): DemoRoute {
  return {
    pathname: "/subject/[subjectId]/assignment/[assignmentId]",
    query: {
      subjectId: store.subjects[0].id,
      assignmentId: homeworkOf(store)!.id,
    },
  };
}

function doneIds(route?: DemoRoute): string[] {
  const store = loadDemoStore(TOPIC);
  return guideProgress(topic, store, route ?? subjectRoute(store)).doneIds;
}

function addNote(id = work().id, body = "<p>Sunlight, water and air.</p>") {
  return call("POST", "v1/file-on-student-assignments/student", {
    studentOnAssignmentId: id,
    body,
    name: "Note 1",
    contentType: "TEXT",
    size: 0,
    type: "tiny-editor",
  });
}

function turnIn(id = work().id) {
  return call("PATCH", "v1/student-on-assignments/student", {
    query: { studentOnAssignmentId: id },
    body: { status: "SUBMITTED" },
  });
}

function grade(id = work().id) {
  return call("POST", TEACHER_REVIEW_PATH, { studentOnAssignmentId: id });
}

function signOut() {
  const store = loadDemoStore(TOPIC);
  store.signedInStudentId = null;
  saveDemoStore(store);
}

// --- Registration and strings ----------------------------------------------

test("the topic is registered under its id, with five steps", () => {
  assert.ok(DEMO_TOPIC_IDS.includes(TOPIC));
  assert.equal(topic.id, TOPIC);
  assert.deepEqual(
    topic.steps.map((step) => step.id),
    ["open-homework", "write-answer", "turn-in", "teacher-grades", "see-score"],
  );
});

test("every string exists in English and Thai, and they differ", () => {
  for (const [name, text] of Object.entries(handInWorkLanguage)) {
    const en = text("en");
    const th = text("th");
    assert.ok(en.trim().length > 0, name);
    assert.ok(th.trim().length > 0, name);
    assert.notEqual(en, th, name);
    assert.match(th, /[฀-๿]/, name);
  }
  for (const language of ["en", "th"] as const) {
    assert.ok(topic.title(language));
    assert.ok(topic.finishTitle(language));
    assert.ok(topic.finishBody(language));
    for (const step of topic.steps) {
      assert.ok(step.title(language), step.id);
      assert.ok(step.body(language), step.id);
      if (step.action) assert.ok(step.action.label(language), step.id);
    }
  }
});

// --- Seed ------------------------------------------------------------------

test("the seed is the sample subject with Homework 1 assigned, nothing handed in", () => {
  for (const language of ["en", "th"] as const) {
    const store = seedHandInWork(language);
    assert.equal(store.topic, TOPIC);
    assert.equal(store.language, language);
    const sample = sampleSubjectOf(store);
    assert.equal(sample.students.length, 10);
    assert.equal(store.signedInStudentId, sample.students[0].id);

    assert.equal(store.assignments.length, 1);
    const homework = homeworkOf(store)!;
    assert.equal(homework.title, handInWorkLanguage.homeworkTitle(language));
    assert.equal(homework.subjectId, sample.subject.id);
    assert.equal(homework.schoolId, sample.subject.schoolId);
    assert.equal(homework.type, "Assignment");
    assert.equal(homework.status, "Published");
    assert.equal(homework.maxScore, HOMEWORK_MAX_SCORE);
    assert.ok(Date.parse(homework.beginDate) < Date.now());
    assert.ok(Date.parse(homework.dueDate!) > Date.now());

    // One row per student of the class, all assigned and pending.
    assert.equal(store.studentOnAssignments.length, 10);
    for (const row of store.studentOnAssignments) {
      assert.equal(row.assignmentId, homework.id);
      assert.equal(row.status, "PENDDING");
      assert.equal(row.isAssigned, true);
      assert.equal(row.score, null);
      const roster = sample.studentOnSubjects.find(
        (item) => item.id === row.studentOnSubjectId,
      );
      assert.ok(roster);
      assert.equal(roster.studentId, row.studentId);
    }
    assert.equal(homeworkWorkOf(store)!.studentId, sample.students[0].id);
    assert.deepEqual(store.fileOnStudentOnAssignments, []);
    assert.deepEqual(store.commentOnAssignments, []);
    for (const id of [
      homework.id,
      ...store.studentOnAssignments.map((row) => row.id),
    ]) {
      assert.match(id, /^[0-9a-f]{24}$/);
    }
  }
});

test("it starts signed in on the subject page, which lists Homework 1", () => {
  const store = loadDemoStore(TOPIC);
  const sample = sampleSubjectOf(store);
  assert.equal(demoStartUrl(TOPIC, store), `/subject/${sample.subject.id}`);
  assert.equal(call("GET", "v1/students/student/get-as-user").status, 200);
  const list = call(
    "GET",
    `v1/assignments/student/subject/${sample.subject.id}`,
  );
  assert.equal(list.status, 200);
  const rows = list.data as { id: string; studentOnAssignment: { id: string } }[];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, homeworkOf(store)!.id);
  assert.equal(rows[0].studentOnAssignment.id, work(store).id);
});

// --- Steps -----------------------------------------------------------------

test("nothing is done on a fresh sample", () => {
  const store = loadDemoStore(TOPIC);
  const progress = guideProgress(topic, store, subjectRoute(store));
  assert.deepEqual(progress.doneIds, []);
  assert.equal(progress.currentStep?.id, "open-homework");
  assert.equal(progress.finished, false);
});

test("step 1 is done once the assignment's title card has been seen, and stays done", () => {
  const store = loadDemoStore(TOPIC);
  assert.ok(!doneIds(homeworkRoute(store)).includes("open-homework"));
  markGuideSeen(store, GUIDE.title);
  saveDemoStore(store);
  assert.ok(doneIds(homeworkRoute(store)).includes("open-homework"));
  // Leaving the page (the turned-in screen goes back to Classwork) keeps it.
  assert.ok(doneIds(subjectRoute(store)).includes("open-homework"));
});

test("step 2 is done by a note or a link, not by a file or someone else's work", () => {
  assert.equal(hasAnswer(loadDemoStore(TOPIC)), false);
  // Another student's note does not count.
  const store = loadDemoStore(TOPIC);
  const other = store.studentOnAssignments.find(
    (row) => row.studentId !== store.signedInStudentId,
  )!;
  const now = new Date().toISOString() as unknown as Date;
  const file = (
    over: Partial<FileOnStudentOnAssignment>,
  ): FileOnStudentOnAssignment => ({
    id: "f".repeat(24),
    createAt: now,
    updateAt: now,
    type: "tiny-editor",
    body: "x",
    contentType: "TEXT",
    name: "Note 1",
    size: 0,
    subjectId: other.subjectId,
    schoolId: other.schoolId,
    studentOnAssignmentId: other.id,
    ...over,
  });
  store.fileOnStudentOnAssignments = [file({})];
  assert.equal(hasAnswer(store), false);
  // A stored file of their own does not count either.
  store.fileOnStudentOnAssignments = [
    file({
      contentType: "FILE",
      type: "image/png",
      studentOnAssignmentId: work(store).id,
    }),
  ];
  assert.equal(hasAnswer(store), false);
  // An old-style link (FILE + link-url) counts.
  store.fileOnStudentOnAssignments = [
    file({
      contentType: "FILE",
      type: "link-url",
      studentOnAssignmentId: work(store).id,
    }),
  ];
  assert.equal(hasAnswer(store), true);

  assert.equal(addNote().status, 201);
  assert.ok(doneIds().includes("write-answer"));
});

test("step 2 also counts a link", () => {
  const res = call("POST", "v1/file-on-student-assignments/student", {
    studentOnAssignmentId: work().id,
    type: "link-url",
    name: "https://example.com/plants",
    body: "https://example.com/plants",
    contentType: "LINK",
    size: 0,
  });
  assert.equal(res.status, 201);
  assert.ok(doneIds().includes("write-answer"));
});

test("step 3 is done once the work is turned in, and stays done after review", () => {
  addNote();
  assert.equal(isTurnedIn(loadDemoStore(TOPIC)), false);
  assert.equal(turnIn().status, 200);
  assert.equal(isTurnedIn(loadDemoStore(TOPIC)), true);
  assert.ok(doneIds().includes("turn-in"));
  grade();
  assert.ok(doneIds().includes("turn-in"));
  // Taken back: not done.
  const store = loadDemoStore(TOPIC);
  work(store).status = "PENDDING";
  saveDemoStore(store);
  assert.ok(!doneIds().includes("turn-in"));
});

test("step 4 needs REVIEWD, a score and a teacher comment", () => {
  addNote();
  turnIn();
  assert.equal(isGraded(loadDemoStore(TOPIC)), false);
  // REVIEWD with a score but no comment is not enough.
  let store = loadDemoStore(TOPIC);
  work(store).status = "REVIEWD";
  work(store).score = 8;
  saveDemoStore(store);
  assert.equal(isGraded(loadDemoStore(TOPIC)), false);
  assert.equal(grade().status, 200);
  store = loadDemoStore(TOPIC);
  assert.equal(isGraded(store), true);
  assert.ok(doneIds().includes("teacher-grades"));
});

test("step 4's panel action grades the student's own work through the fake server", () => {
  const step = topic.steps.find((item) => item.id === "teacher-grades")!;
  assert.ok(step.action);
  assert.equal(step.target, null);
  addNote();
  turnIn();
  const requests = step.action.requests(loadDemoStore(TOPIC));
  assert.deepEqual(requests, [
    {
      method: "POST",
      path: TEACHER_REVIEW_PATH,
      body: { studentOnAssignmentId: work().id },
    },
  ]);
  // Plain data: it crosses into the framed app as a message.
  assert.deepEqual(JSON.parse(JSON.stringify(requests)), requests);
  for (const request of requests) {
    assert.equal(
      handleDemoRequest({ ...request, query: {} }).status,
      200,
    );
  }
  assert.equal(isGraded(loadDemoStore(TOPIC)), true);
  // With nobody signed in there is no work to grade.
  signOut();
  assert.deepEqual(step.action.requests(loadDemoStore(TOPIC)), []);
});

test("step 5 is done once the reviewed card has been seen", () => {
  const store = loadDemoStore(TOPIC);
  markGuideSeen(store, GUIDE.reviewed);
  saveDemoStore(store);
  assert.ok(doneIds().includes("see-score"));
});

test("the whole walk finishes the topic", () => {
  let store = loadDemoStore(TOPIC);
  markGuideSeen(store, GUIDE.title);
  saveDemoStore(store);
  addNote();
  turnIn();
  let progress = guideProgress(topic, loadDemoStore(TOPIC), subjectRoute(store));
  assert.equal(progress.currentStep?.id, "teacher-grades");
  grade();
  store = loadDemoStore(TOPIC);
  markGuideSeen(store, GUIDE.reviewed);
  saveDemoStore(store);
  progress = guideProgress(topic, loadDemoStore(TOPIC), homeworkRoute(store));
  assert.equal(progress.finished, true);
  assert.equal(progress.doneCount, 5);
});

test("each step rings a real control, the grading step none", () => {
  const store = loadDemoStore(TOPIC);
  const route = subjectRoute(store);
  const targets = Object.fromEntries(
    topic.steps.map((step) => [step.id, stepTargets(step, route)]),
  );
  assert.deepEqual(targets["open-homework"], [GUIDE.card, "tab-classwork"]);
  assert.equal(targets["write-answer"][0], GUIDE.noteSave);
  assert.equal(targets["turn-in"][0], GUIDE.markDone);
  assert.deepEqual(targets["teacher-grades"], []);
  assert.ok(targets["see-score"].includes(GUIDE.reviewed));
  // On a tab that does not list the work, every step but the panel's own
  // leads back to Classwork.
  for (const id of ["open-homework", "write-answer", "turn-in", "see-score"]) {
    assert.equal(targets[id].at(-1), "tab-classwork", id);
  }
});

// --- Handlers: the student's work status ------------------------------------

test("PATCH work: turn in sets SUBMITTED and completedAt; take back clears it", () => {
  const res = turnIn();
  assert.equal(res.status, 200);
  const turned = res.data as StudentOnAssignment;
  assert.equal(turned.status, "SUBMITTED");
  assert.ok(turned.completedAt);
  const back = call("PATCH", "v1/student-on-assignments/student", {
    query: { studentOnAssignmentId: work().id },
    body: { status: "PENDDING" },
  });
  assert.equal(back.status, 200);
  const stored = work();
  assert.equal(stored.status, "PENDDING");
  assert.equal(stored.completedAt, undefined);
});

test("PATCH work: a student cannot grade, set a score or change reviewed work", () => {
  const id = work().id;
  const reviewSelf = call("PATCH", "v1/student-on-assignments/student", {
    query: { studentOnAssignmentId: id },
    body: { status: "REVIEWD" },
  });
  assert.equal(reviewSelf.status, 403);
  // A score on an Assignment is dropped, as the server does.
  call("PATCH", "v1/student-on-assignments/student", {
    query: { studentOnAssignmentId: id },
    body: { status: "SUBMITTED", score: 5 },
  });
  assert.equal(work().score, null);
  const tooHigh = call("PATCH", "v1/student-on-assignments/student", {
    query: { studentOnAssignmentId: id },
    body: { score: HOMEWORK_MAX_SCORE + 1 },
  });
  assert.equal(tooHigh.status, 400);
  grade(id);
  const afterReview = call("PATCH", "v1/student-on-assignments/student", {
    query: { studentOnAssignmentId: id },
    body: { status: "PENDDING" },
  });
  assert.equal(afterReview.status, 403);
  assert.equal(work().status, "REVIEWD");
});

test("PATCH work: refuses another student's work, unknown work and nobody signed in", () => {
  const store = loadDemoStore(TOPIC);
  const other = store.studentOnAssignments.find(
    (row) => row.studentId !== store.signedInStudentId,
  )!;
  assert.equal(turnIn(other.id).status, 403);
  assert.equal(turnIn("0".repeat(24)).status, 404);
  assert.equal(
    call("PATCH", "v1/student-on-assignments/student", { body: {} }).status,
    400,
  );
  signOut();
  assert.equal(turnIn(other.id).status, 401);
  assert.equal(
    loadDemoStore(TOPIC).studentOnAssignments.find((row) => row.id === other.id)!
      .status,
    "PENDDING",
  );
});

test("PATCH work: an archived subject is read-only", () => {
  const store = loadDemoStore(TOPIC);
  store.subjects[0].isAchieved = true;
  saveDemoStore(store);
  assert.equal(turnIn().status, 403);
  assert.equal(addNote().status, 403);
});

// --- Handlers: items of the work --------------------------------------------

test("POST item: a note is stored on the student's work and listed", () => {
  const res = addNote();
  assert.equal(res.status, 201);
  const file = res.data as FileOnStudentOnAssignment;
  assert.equal(file.contentType, "TEXT");
  assert.equal(file.studentOnAssignmentId, work().id);
  assert.equal(file.name, "Note 1");
  assert.match(file.id, /^[0-9a-f]{24}$/);
  const list = call(
    "GET",
    `v1/file-on-student-assignments/student-on-assignment/${work().id}/student`,
  );
  assert.equal(list.status, 200);
  assert.deepEqual(
    (list.data as FileOnStudentOnAssignment[]).map((row) => row.id),
    [file.id],
  );
});

test("POST item: an old-style link becomes LINK; a stored file is not available", () => {
  const link = call("POST", "v1/file-on-student-assignments/student", {
    studentOnAssignmentId: work().id,
    type: "link-url",
    name: "https://example.com",
    body: "https://example.com",
    contentType: "FILE",
    size: 0,
  });
  assert.equal(link.status, 201);
  assert.equal((link.data as FileOnStudentOnAssignment).contentType, "LINK");
  const upload = call("POST", "v1/file-on-student-assignments/student", {
    studentOnAssignmentId: work().id,
    type: "image/png",
    name: "photo.png",
    body: "https://storage.example.com/photo.png",
    contentType: "FILE",
    blurHash: "x",
    size: 1000,
  });
  assert.equal(upload.status, 501);
  assert.equal(loadDemoStore(TOPIC).fileOnStudentOnAssignments.length, 1);
});

test("POST item: refuses an empty body, another student's work and nobody signed in", () => {
  assert.equal(addNote(work().id, "").status, 400);
  const store = loadDemoStore(TOPIC);
  const other = store.studentOnAssignments.find(
    (row) => row.studentId !== store.signedInStudentId,
  )!;
  assert.equal(addNote(other.id).status, 403);
  assert.equal(addNote("0".repeat(24)).status, 404);
  signOut();
  assert.equal(addNote(other.id).status, 401);
  assert.equal(loadDemoStore(TOPIC).fileOnStudentOnAssignments.length, 0);
});

test("PATCH item: edits the student's own note", () => {
  const file = addNote().data as FileOnStudentOnAssignment;
  const res = call("PATCH", "v1/file-on-student-assignments/student", {
    query: { id: file.id },
    body: { body: "<p>Light and water.</p>", name: "My answer" },
  });
  assert.equal(res.status, 200);
  const stored = loadDemoStore(TOPIC).fileOnStudentOnAssignments[0];
  assert.equal(stored.body, "<p>Light and water.</p>");
  assert.equal(stored.name, "My answer");
  assert.equal(
    call("PATCH", "v1/file-on-student-assignments/student", {
      query: { id: "0".repeat(24) },
      body: { name: "x" },
    }).status,
    404,
  );
});

test("PATCH item: a stored file may only be renamed; another student's item is refused", () => {
  const store = loadDemoStore(TOPIC);
  const other = store.studentOnAssignments.find(
    (row) => row.studentId !== store.signedInStudentId,
  )!;
  const now = new Date().toISOString() as unknown as Date;
  const base = {
    createAt: now,
    updateAt: now,
    name: "photo.png",
    size: 10,
    subjectId: other.subjectId,
    schoolId: other.schoolId,
  };
  store.fileOnStudentOnAssignments = [
    {
      ...base,
      id: "a".repeat(24),
      type: "image/png",
      body: "https://storage.example.com/a.png",
      contentType: "FILE",
      studentOnAssignmentId: work(store).id,
    },
    {
      ...base,
      id: "b".repeat(24),
      type: "tiny-editor",
      body: "<p>theirs</p>",
      contentType: "TEXT",
      studentOnAssignmentId: other.id,
    },
  ];
  saveDemoStore(store);
  assert.equal(
    call("PATCH", "v1/file-on-student-assignments/student", {
      query: { id: "a".repeat(24) },
      body: { body: "https://storage.example.com/other.png" },
    }).status,
    403,
  );
  assert.equal(
    call("PATCH", "v1/file-on-student-assignments/student", {
      query: { id: "a".repeat(24) },
      body: { name: "renamed.png" },
    }).status,
    200,
  );
  assert.equal(
    call("PATCH", "v1/file-on-student-assignments/student", {
      query: { id: "b".repeat(24) },
      body: { body: "<p>mine now</p>" },
    }).status,
    403,
  );
  assert.equal(
    call("DELETE", `v1/file-on-student-assignments/${"b".repeat(24)}/student`)
      .status,
    403,
  );
});

test("DELETE item: removes the student's own item unless the subject forbids it", () => {
  const first = addNote().data as FileOnStudentOnAssignment;
  const res = call(
    "DELETE",
    `v1/file-on-student-assignments/${first.id}/student`,
  );
  assert.equal(res.status, 200);
  assert.equal(loadDemoStore(TOPIC).fileOnStudentOnAssignments.length, 0);
  assert.equal(
    call("DELETE", `v1/file-on-student-assignments/${first.id}/student`)
      .status,
    404,
  );
  const second = addNote().data as FileOnStudentOnAssignment;
  const store = loadDemoStore(TOPIC);
  store.subjects[0].allowStudentDeleteWork = false;
  saveDemoStore(store);
  assert.equal(
    call("DELETE", `v1/file-on-student-assignments/${second.id}/student`)
      .status,
    403,
  );
  assert.equal(loadDemoStore(TOPIC).fileOnStudentOnAssignments.length, 1);
});

// --- Handlers: comments ------------------------------------------------------

test("comments: the student writes, edits and deletes their own", () => {
  const res = call("POST", "v1/comment-assignments/student", {
    content: "<p>Is a diagram OK?</p>",
    studentOnAssignmentId: work().id,
  });
  assert.equal(res.status, 201);
  const comment = res.data as CommentOnAssignment;
  const store = loadDemoStore(TOPIC);
  assert.equal(comment.studentId, store.signedInStudentId);
  assert.equal(comment.firstName, work(store).firstName);
  const list = call(
    "GET",
    `v1/comment-assignments/studentOnAssignmentId/${work().id}/student`,
  );
  assert.deepEqual(
    (list.data as CommentOnAssignment[]).map((row) => row.id),
    [comment.id],
  );
  const edit = call("PATCH", "v1/comment-assignments/student", {
    query: { commentOnAssignmentId: comment.id },
    body: { content: "<p>Can I add a diagram?</p>" },
  });
  assert.equal(edit.status, 200);
  assert.equal(
    loadDemoStore(TOPIC).commentOnAssignments[0].content,
    "<p>Can I add a diagram?</p>",
  );
  assert.equal(
    call("DELETE", `v1/comment-assignments/${comment.id}/student`).status,
    200,
  );
  assert.equal(loadDemoStore(TOPIC).commentOnAssignments.length, 0);
});

test("comments: refuses empty text, others' work, the teacher's comment and nobody signed in", () => {
  assert.equal(
    call("POST", "v1/comment-assignments/student", {
      content: "  ",
      studentOnAssignmentId: work().id,
    }).status,
    400,
  );
  const store = loadDemoStore(TOPIC);
  const other = store.studentOnAssignments.find(
    (row) => row.studentId !== store.signedInStudentId,
  )!;
  assert.equal(
    call("POST", "v1/comment-assignments/student", {
      content: "hi",
      studentOnAssignmentId: other.id,
    }).status,
    403,
  );
  addNote();
  turnIn();
  grade();
  const teacherComment = loadDemoStore(TOPIC).commentOnAssignments[0];
  assert.equal(
    call("DELETE", `v1/comment-assignments/${teacherComment.id}/student`)
      .status,
    403,
  );
  assert.equal(
    call("PATCH", "v1/comment-assignments/student", {
      query: { commentOnAssignmentId: teacherComment.id },
      body: { content: "changed" },
    }).status,
    403,
  );
  signOut();
  assert.equal(
    call("POST", "v1/comment-assignments/student", {
      content: "hi",
      studentOnAssignmentId: work(store).id,
    }).status,
    401,
  );
  assert.equal(loadDemoStore(TOPIC).commentOnAssignments.length, 1);
});

// --- Handler: the teacher's review (panel action) ----------------------------

test("teacher review: REVIEWD with a score and one teacher comment, in the visitor's language", () => {
  addNote();
  turnIn();
  const res = grade();
  assert.equal(res.status, 200);
  const graded = work();
  assert.equal(graded.status, "REVIEWD");
  assert.equal(graded.score, 9);
  assert.ok(graded.reviewdAt);
  assert.ok(graded.completedAt);
  const store = loadDemoStore(TOPIC);
  assert.equal(store.commentOnAssignments.length, 1);
  const comment = store.commentOnAssignments[0];
  const teacher = sampleSubjectOf(store).teacher!;
  assert.equal(comment.studentOnAssignmentId, graded.id);
  assert.equal(comment.teacherOnSubjectId, teacher.id);
  assert.equal(comment.userId, teacher.userId);
  assert.equal(comment.studentId, undefined);
  assert.equal(comment.content, handInWorkLanguage.teacherComment("en"));
  // What the student's screens read.
  const rubric = call(
    "GET",
    `v1/rubric-scores/student-on-assignment/${graded.id}/student`,
  );
  assert.deepEqual(rubric.data, {
    studentOnAssignmentId: graded.id,
    finalScore: 9,
    maxScore: HOMEWORK_MAX_SCORE,
    rubric: null,
  });
  const list = call(
    "GET",
    `v1/assignments/student/subject/${store.subjects[0].id}`,
  );
  const row = (list.data as { studentOnAssignment: StudentOnAssignment }[])[0];
  assert.equal(row.studentOnAssignment.status, "REVIEWD");
  assert.equal(row.studentOnAssignment.score, 9);
});

test("teacher review: pressed again changes nothing; refuses work not turned in", () => {
  assert.equal(grade().status, 400);
  assert.equal(work().status, "PENDDING");
  assert.equal(grade("0".repeat(24)).status, 404);
  addNote();
  turnIn();
  grade();
  const before = JSON.stringify(loadDemoStore(TOPIC));
  assert.equal(grade().status, 200);
  assert.equal(JSON.stringify(loadDemoStore(TOPIC)), before);
});

test("teacher review: the Thai sample gets the Thai comment", () => {
  exitDemo();
  enterDemo(TOPIC, "th");
  resetDemoStore(TOPIC);
  assert.equal(loadDemoStore(TOPIC).language, "th");
  addNote();
  turnIn();
  grade();
  assert.equal(
    loadDemoStore(TOPIC).commentOnAssignments[0].content,
    handInWorkLanguage.teacherComment("th"),
  );
});

test("the work's routes answer in a store without Homework 1 (another topic's sample)", () => {
  const store = loadDemoStore(TOPIC);
  store.assignments = [];
  store.studentOnAssignments = [];
  saveDemoStore(store);
  assert.equal(homeworkWorkOf(loadDemoStore(TOPIC)), null);
  assert.equal(hasAnswer(loadDemoStore(TOPIC)), false);
  assert.equal(isTurnedIn(loadDemoStore(TOPIC)), false);
  assert.equal(isGraded(loadDemoStore(TOPIC)), false);
  assert.equal(turnIn("0".repeat(24)).status, 404);
  assert.equal(addNote("0".repeat(24)).status, 404);
  assert.equal(grade("0".repeat(24)).status, 404);
  assert.ok(sampleAssignmentUrl(store, "x").startsWith("/subject/"));
});
