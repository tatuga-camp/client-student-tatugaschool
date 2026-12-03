// Tests of topic "what-students-see": the seed, every step's done-rule and
// every handler the topic registers.

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { whatStudentsSeeLanguage } from "../../data/languages/demo/what-students-see";
import type {
  Announcement,
  CommentOnAnnouncement,
  Student,
} from "../../interfaces";
import type { ResponseGetOverviewAssignmentService } from "../../services/assignment";
import type { ResponseGetAttendanceTablesService } from "../../services/attendance";
import type { ResponseToggleAnnouncementReactionService } from "../../services/announcement";
import {
  DemoRoute,
  guideProgress,
  hasSeenGuide,
  markGuideSeen,
  pendingSeenGuides,
  stepTargets,
} from "../guide";
import { DEMO_TOPIC_IDS, enterDemo, exitDemo } from "../mode";
import {
  sampleSubjectOf,
  signInSample,
  WELCOME_URL,
} from "../seeds/sampleSubject";
import {
  sampleStatusIndex,
  seedWhatStudentsSee,
} from "../seeds/what-students-see";
import { DemoMethod, handleDemoRequest } from "../server/router";
import {
  DemoStore,
  loadDemoStore,
  resetDemoStore,
  saveDemoStore,
} from "../store";
import { installTestWindow, removeTestWindow } from "../testWindow";
import { demoStartUrl, getTopic } from "./index";
import { hasSignedIn, moreTarget, SEEN } from "./what-students-see";

const TOPIC = "what-students-see";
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

/** Signs in the sample's student `number` in the kept store and returns it. */
function signIn(number = 1): { store: DemoStore; student: Student } {
  const store = loadDemoStore(TOPIC);
  const student = signInSample(store, number);
  saveDemoStore(store);
  return { store: loadDemoStore(TOPIC), student };
}

const HOME: DemoRoute = { pathname: "/subject/[subjectId]", query: {} };
const tab = (name: string): DemoRoute => ({
  pathname: "/subject/[subjectId]",
  query: { subjectId: "x", tab: name },
});

// ---- Topic and strings -----------------------------------------------------

test("the topic is registered under its id with the design's five steps", () => {
  assert.ok(DEMO_TOPIC_IDS.includes(TOPIC));
  assert.equal(topic.id, TOPIC);
  assert.deepEqual(
    topic.steps.map((step) => step.id),
    [
      "join-with-code",
      "pick-name",
      "open-classwork",
      "open-progress",
      "announcement-or-me",
    ],
  );
});

test("every string exists in English and Thai, and they differ", () => {
  for (const [name, text] of Object.entries(whatStudentsSeeLanguage)) {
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
    }
  }
});

test("the first step names the class code the sample uses", () => {
  const store = loadDemoStore(TOPIC);
  const code = store.subjects[0].code.toUpperCase();
  for (const language of ["en", "th"] as const) {
    assert.ok(topic.steps[0].title(language).includes(code), language);
    assert.ok(topic.steps[0].body(language).includes(code), language);
  }
});

// ---- Seed ------------------------------------------------------------------

test("the seed is the sample subject, in the language asked for", () => {
  for (const language of ["en", "th"] as const) {
    const store = seedWhatStudentsSee(language);
    assert.equal(store.topic, TOPIC);
    assert.equal(store.language, language);
    assert.equal(store.signedInStudentId, null);
    const sample = sampleSubjectOf(store);
    assert.equal(sample.students.length, 10);
    assert.equal(sample.studentOnSubjects.length, 10);
    const thai = /[฀-๿]/;
    const texts = [
      ...store.assignments.flatMap((row) => [row.title, row.description]),
      ...store.announcements.flatMap((row) => [row.title, row.content]),
      ...store.commentOnAnnouncements.map((row) => row.content),
      ...store.commentOnAssignments.map((row) => row.content),
      ...store.attendances.map((row) => row.status),
    ];
    for (const text of texts) {
      if (language === "th") assert.match(text, thai, text);
      else assert.doesNotMatch(text, thai, text);
    }
  }
});

test("every student has 3 published assignments in 3 different states", () => {
  const store = seedWhatStudentsSee("en");
  assert.equal(store.assignments.length, 3);
  for (const assignment of store.assignments) {
    assert.equal(assignment.status, "Published");
    assert.equal(assignment.type, "Assignment");
  }
  const now = Date.now();
  for (const student of store.students) {
    const works = store.studentOnAssignments.filter(
      (row) => row.studentId === student.id && row.isAssigned,
    );
    assert.equal(works.length, 3);
    const byStatus = new Map(works.map((row) => [row.status, row]));
    assert.deepEqual(
      [...byStatus.keys()].sort(),
      ["PENDDING", "REVIEWD", "SUBMITTED"],
    );
    const reviewed = byStatus.get("REVIEWD")!;
    assert.equal(typeof reviewed.score, "number");
    assert.equal(byStatus.get("SUBMITTED")!.score, null);
    // The work still to do is due in the future; the others are handed in.
    const todo = store.assignments.find(
      (row) => row.id === byStatus.get("PENDDING")!.assignmentId,
    )!;
    assert.ok(new Date(todo.dueDate!).getTime() > now);
    // Handed-in work has the student's answer; the graded one a teacher comment.
    for (const status of ["REVIEWD", "SUBMITTED"] as const) {
      const work = byStatus.get(status)!;
      assert.ok(work.completedAt);
      assert.equal(
        store.fileOnStudentOnAssignments.filter(
          (row) =>
            row.studentOnAssignmentId === work.id &&
            row.contentType === "TEXT",
        ).length,
        1,
      );
    }
    assert.equal(
      store.commentOnAssignments.filter(
        (row) => row.studentOnAssignmentId === reviewed.id,
      ).length,
      1,
    );
  }
});

test("the seed has 2 announcements, attendance history and some points", () => {
  const store = seedWhatStudentsSee("th");
  assert.equal(store.announcements.length, 2);
  const commented = store.announcements.find(
    (row) => row._count.comments > 0,
  );
  assert.ok(commented);
  assert.equal(
    store.commentOnAnnouncements.filter(
      (row) => row.announcementId === commented.id,
    ).length,
    commented._count.comments,
  );
  assert.ok(store.announcements.every((row) => row.reactions.length > 0));

  assert.equal(store.attendanceRows.length, 8);
  assert.equal(store.attendances.length, 80);
  const titles = new Set(store.attendances.map((row) => row.status));
  const statusTitles = store.attendanceTables[0].statusLists.map(
    (status) => status.title,
  );
  for (const title of titles) assert.ok(statusTitles.includes(title), title);
  // Mostly present, but every other kind of day shows somewhere.
  assert.ok(titles.size >= 4);
  const present = store.attendances.filter(
    (row) => row.status === statusTitles[0],
  ).length;
  assert.ok(present / store.attendances.length > 0.7);
  for (const row of store.attendanceRows) {
    assert.ok(new Date(row.startDate as unknown as string).getTime() < Date.now());
    const day = new Date(row.startDate as unknown as string).getDay();
    assert.ok(day !== 0 && day !== 6, "a weekday");
  }

  for (const row of store.studentOnSubjects) {
    assert.ok(
      store.scoreOnStudents.some((score) => score.studentOnSubjectId === row.id),
    );
  }
  for (const student of store.students) {
    assert.equal(
      store.notifications.filter((row) => row.studentId === student.id).length,
      1,
    );
  }
});

test("sampleStatusIndex only names the first four statuses", () => {
  for (let i = 0; i < 10; i += 1) {
    for (let j = 0; j < 8; j += 1) {
      assert.ok([0, 1, 2, 3].includes(sampleStatusIndex(i, j)));
    }
  }
});

test("every record id in the seed is unique", () => {
  const store = seedWhatStudentsSee("en");
  const ids: string[] = [];
  for (const value of Object.values(store)) {
    if (!Array.isArray(value)) continue;
    for (const row of value as { id?: unknown }[]) {
      if (typeof row?.id === "string") ids.push(row.id);
    }
  }
  for (const announcement of store.announcements) {
    ids.push(...announcement.reactions.map((row) => row.id));
  }
  assert.equal(new Set(ids).size, ids.length);
});

test("it starts on the welcome page with nobody signed in", () => {
  const store = loadDemoStore(TOPIC);
  assert.equal(store.signedInStudentId, null);
  assert.equal(demoStartUrl(TOPIC, store), WELCOME_URL);
  // The pick-your-name page can load the subject without signing in.
  assert.equal(
    call("GET", `/v1/subjects/code/${store.subjects[0].code}`).status,
    200,
  );
});

// ---- Steps -----------------------------------------------------------------

test("nothing is done on a fresh sample", () => {
  const store = loadDemoStore(TOPIC);
  const progress = guideProgress(topic, store, {
    pathname: "/welcome",
    query: {},
  });
  assert.deepEqual(progress.doneIds, []);
  assert.equal(progress.currentStep?.id, "join-with-code");
  assert.equal(progress.finished, false);
  assert.deepEqual(pendingSeenGuides(topic, store).sort(), [
    SEEN.more,
    SEEN.progress,
    SEEN.classwork,
    SEEN.pickName,
  ].sort());
});

test("step 1 is done once the pick-your-name tiles have been on screen", () => {
  const store = loadDemoStore(TOPIC);
  markGuideSeen(store, "pick-student");
  const progress = guideProgress(topic, store, {
    pathname: "/",
    query: { subject_code: "tatuga" },
  });
  assert.deepEqual(progress.doneIds, ["join-with-code"]);
  assert.equal(progress.currentStep?.id, "pick-name");
});

test("signing in ticks step 1 too, however fast the name was tapped", () => {
  const store = loadDemoStore(TOPIC);
  assert.equal(hasSeenGuide(store, SEEN.pickName), false);
  const response = call("POST", "/v1/auth/student/sign-in", {
    studentId: store.students[2].id,
  });
  assert.equal(response.status, 200);
  const after = loadDemoStore(TOPIC);
  assert.equal(hasSeenGuide(after, SEEN.pickName), true);
  const progress = guideProgress(topic, after, HOME);
  assert.deepEqual(progress.doneIds, ["join-with-code", "pick-name"]);
  assert.equal(progress.currentStep?.id, "open-classwork");
  // Logged out again (Me tab): step 1 stays, step 2 is asked for again.
  after.signedInStudentId = null;
  const out = guideProgress(topic, after, { pathname: "/welcome", query: {} });
  assert.deepEqual(out.doneIds, ["join-with-code"]);
  assert.equal(out.currentStep?.id, "pick-name");
  // A sign-in that fails records nothing.
  const fresh = resetDemoStore(TOPIC);
  assert.equal(call("POST", "/v1/auth/student/sign-in", {}).status, 400);
  assert.equal(hasSeenGuide(loadDemoStore(TOPIC), SEEN.pickName), false);
  assert.deepEqual(guideProgress(topic, fresh, HOME).doneIds, []);
});

test("step 2 is done while the store has a signed-in student it knows", () => {
  const store = loadDemoStore(TOPIC);
  assert.equal(hasSignedIn(store), false);
  signInSample(store, 4);
  assert.equal(hasSignedIn(store), true);
  assert.ok(guideProgress(topic, store, HOME).doneIds.includes("pick-name"));
  store.signedInStudentId = "000000000000000000000000";
  assert.equal(hasSignedIn(store), false);
  store.signedInStudentId = null;
  assert.ok(!guideProgress(topic, store, HOME).doneIds.includes("pick-name"));
});

test("steps 3 to 5 are done by what has been seen, in any order", () => {
  const store = loadDemoStore(TOPIC);
  signInSample(store, 1);
  markGuideSeen(store, SEEN.pickName);
  markGuideSeen(store, SEEN.more);
  let progress = guideProgress(topic, store, tab("me"));
  assert.deepEqual(progress.doneIds, [
    "join-with-code",
    "pick-name",
    "announcement-or-me",
  ]);
  assert.equal(progress.currentStep?.id, "open-classwork");
  markGuideSeen(store, SEEN.classwork);
  progress = guideProgress(topic, store, tab("classwork"));
  assert.equal(progress.currentStep?.id, "open-progress");
  markGuideSeen(store, SEEN.progress);
  // Wherever the visitor is now, the topic stays finished.
  for (const route of [tab("progress"), tab("classwork"), HOME]) {
    progress = guideProgress(topic, store, route);
    assert.equal(progress.finished, true);
    assert.equal(progress.currentStep, null);
  }
});

test("Start over clears every step", () => {
  const store = loadDemoStore(TOPIC);
  signInSample(store, 1);
  for (const name of Object.values(SEEN)) markGuideSeen(store, name);
  saveDemoStore(store);
  assert.equal(guideProgress(topic, loadDemoStore(TOPIC), HOME).finished, true);
  const fresh = resetDemoStore(TOPIC);
  assert.deepEqual(guideProgress(topic, fresh, HOME).doneIds, []);
});

test("each step rings the real control it asks for", () => {
  const welcome: DemoRoute = { pathname: "/welcome", query: {} };
  const [join, pick, classwork, progress, more] = topic.steps;
  assert.deepEqual(stepTargets(join, welcome), ["join-form"]);
  // The name tiles; back on the welcome page, its form.
  assert.deepEqual(stepTargets(pick, welcome), ["pick-student", "join-form"]);
  assert.deepEqual(stepTargets(classwork, HOME), ["tab-classwork"]);
  assert.deepEqual(stepTargets(progress, HOME), ["tab-progress"]);
  assert.deepEqual(stepTargets(more, tab("classwork")), [
    "classwork-announcements",
    "tab-me",
  ]);
  assert.deepEqual(stepTargets(more, tab("progress")), ["tab-me"]);
  assert.deepEqual(moreTarget(HOME), ["tab-me"]);
});

// ---- Handlers --------------------------------------------------------------

test("the student's reads show the seed: work, scores, attendance", () => {
  const { store, student } = signIn(3);
  const subjectId = store.subjects[0].id;
  const work = call("GET", `/v1/assignments/student/subject/${subjectId}`);
  assert.equal(work.status, 200);
  assert.equal((work.data as unknown[]).length, 3);

  const overview = call(
    "GET",
    `/v1/assignments/subject/${subjectId}/student/${student.id}/overview`,
  );
  assert.equal(overview.status, 200);
  const data = overview.data as ResponseGetOverviewAssignmentService;
  assert.equal(data.assignments.length, 3);
  assert.ok(data.scoreOnSubjects.some((item) => item.students.length > 0));

  const attendance = call(
    "GET",
    `/v1/attendance-tables/student/${student.id}/subject/${subjectId}`,
  );
  assert.equal(attendance.status, 200);
  const [table] = attendance.data as ResponseGetAttendanceTablesService;
  assert.equal(table.rows.length, 8);
  assert.equal(table.attendances.length, 8);
});

test("announcements: newest first, counts worked out from the comments", () => {
  const { store } = signIn(1);
  const subjectId = store.subjects[0].id;
  const res = call("GET", `/v1/announcements/subject/${subjectId}/student`);
  assert.equal(res.status, 200);
  const list = res.data as Announcement[];
  assert.equal(list.length, 2);
  assert.ok(list[0].createAt > list[1].createAt);
  assert.equal(list[0]._count.comments, 1);
  assert.equal(list[1]._count.comments, 0);
});

test("announcements need a signed-in student of the subject", () => {
  const store = loadDemoStore(TOPIC);
  const subjectId = store.subjects[0].id;
  assert.equal(
    call("GET", `/v1/announcements/subject/${subjectId}/student`).status,
    401,
  );
  signIn(1);
  assert.equal(
    call("GET", `/v1/announcements/subject/${"f".repeat(24)}/student`).status,
    404,
  );
});

test("a student comments on an announcement and deletes only their own", () => {
  const { store, student } = signIn(1);
  const subjectId = store.subjects[0].id;
  const announcement = store.announcements[1];
  const res = call("POST", "/v1/comment-on-announcements/student", {
    announcementId: announcement.id,
    content: "See you there",
  });
  assert.equal(res.status, 201);
  const comment = res.data as CommentOnAnnouncement;
  assert.equal(comment.studentId, student.id);
  assert.equal(comment.firstName, student.firstName);
  assert.equal(comment.announcementId, announcement.id);

  const listed = call(
    "GET",
    `/v1/comment-on-announcements/announcement/${announcement.id}/student`,
  ).data as CommentOnAnnouncement[];
  assert.ok(listed.some((row) => row.id === comment.id));
  const counts = () =>
    (
      call("GET", `/v1/announcements/subject/${subjectId}/student`)
        .data as Announcement[]
    ).find((row) => row.id === announcement.id)!._count.comments;
  assert.equal(counts(), 1);

  // Someone else's comment stays.
  const other = store.commentOnAnnouncements[0];
  assert.notEqual(other.studentId, student.id);
  assert.equal(
    call("DELETE", `/v1/comment-on-announcements/${other.id}/student`).status,
    403,
  );
  assert.equal(
    call("DELETE", `/v1/comment-on-announcements/${comment.id}/student`).status,
    200,
  );
  assert.equal(counts(), 0);
  assert.equal(
    call("DELETE", `/v1/comment-on-announcements/${comment.id}/student`).status,
    404,
  );
});

test("a comment needs content, a known announcement and a signed-in student", () => {
  const store = loadDemoStore(TOPIC);
  const announcementId = store.announcements[0].id;
  assert.equal(
    call("POST", "/v1/comment-on-announcements/student", {
      announcementId,
      content: "hi",
    }).status,
    401,
  );
  signIn(2);
  assert.equal(
    call("POST", "/v1/comment-on-announcements/student", {
      announcementId,
      content: "  ",
    }).status,
    400,
  );
  assert.equal(
    call("POST", "/v1/comment-on-announcements/student", {
      announcementId: "f".repeat(24),
      content: "hi",
    }).status,
    404,
  );
  // An archived subject takes no comments.
  const archived = loadDemoStore(TOPIC);
  archived.subjects[0].isAchieved = true;
  saveDemoStore(archived);
  assert.equal(
    call("POST", "/v1/comment-on-announcements/student", {
      announcementId,
      content: "hi",
    }).status,
    403,
  );
});

test("a reaction is added, switched and removed, one per student", () => {
  const { store, student } = signIn(1);
  const announcement = store.announcements[0];
  const before = announcement.reactions.length;
  const toggle = (emoji: string) =>
    call("POST", "/v1/reaction-on-announcements/toggle/student", {
      announcementId: announcement.id,
      emoji,
    });
  const reactionsNow = () =>
    loadDemoStore(TOPIC).announcements.find(
      (row) => row.id === announcement.id,
    )!.reactions;

  let res = toggle("👍");
  assert.equal(res.status, 201);
  assert.equal(
    (res.data as ResponseToggleAnnouncementReactionService).action,
    "added",
  );
  assert.equal(reactionsNow().length, before + 1);

  res = toggle("🎉");
  assert.equal(
    (res.data as ResponseToggleAnnouncementReactionService).action,
    "switched",
  );
  const mine = reactionsNow().filter((row) => row.studentId === student.id);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].emoji, "🎉");

  res = toggle("🎉");
  assert.equal(
    (res.data as ResponseToggleAnnouncementReactionService).action,
    "removed",
  );
  assert.equal(reactionsNow().length, before);
});

test("a reaction needs a signed-in student and a known announcement", () => {
  const store = loadDemoStore(TOPIC);
  const body = { announcementId: store.announcements[0].id, emoji: "👍" };
  assert.equal(
    call("POST", "/v1/reaction-on-announcements/toggle/student", body).status,
    401,
  );
  signIn(1);
  assert.equal(
    call("POST", "/v1/reaction-on-announcements/toggle/student", {
      ...body,
      announcementId: "f".repeat(24),
    }).status,
    404,
  );
});

test("the Me tab saves a new name everywhere the student's name is copied", () => {
  const { student } = signIn(1);
  const res = call("PATCH", "/v1/students/student", {
    query: { studentId: student.id },
    body: { title: "Mx.", firstName: "Sam", lastName: "Lee" },
  });
  assert.equal(res.status, 200);
  assert.equal((res.data as Student).firstName, "Sam");
  const after = loadDemoStore(TOPIC);
  const mine = <T extends { studentId?: string; firstName: string }>(
    rows: T[],
  ) => rows.filter((row) => row.studentId === student.id);
  assert.equal(after.students.find((row) => row.id === student.id)!.firstName, "Sam");
  for (const rows of [
    mine(after.studentOnSubjects),
    mine(after.studentOnAssignments),
  ]) {
    assert.ok(rows.length > 0);
    assert.ok(rows.every((row) => row.firstName === "Sam"));
  }
  // The signed-in student reads back the new name.
  assert.equal(
    (call("GET", "/v1/students/student/get-as-user").data as Student).lastName,
    "Lee",
  );
});

test("the Me tab refuses a password, a photo, another student and an empty name", () => {
  const { store, student } = signIn(1);
  const patch = (body: unknown, studentId = student.id) =>
    call("PATCH", "/v1/students/student", { query: { studentId }, body });
  assert.equal(patch({ password: "secret" }).status, 501);
  assert.equal(patch({ photo: "https://x/y.png", blurHash: "abc" }).status, 501);
  assert.equal(patch({ photo: "https://x/y.png" }).status, 400);
  assert.equal(patch({ firstName: " " }).status, 400);
  assert.equal(patch({ firstName: "Sam" }, store.students[1].id).status, 403);
  assert.equal(patch({ firstName: "Sam" }, "f".repeat(24)).status, 404);
  // Nothing was kept by a refused save, and no password exists anywhere.
  const after = loadDemoStore(TOPIC);
  assert.equal(
    after.students.find((row) => row.id === student.id)!.firstName,
    student.firstName,
  );
  assert.ok(!JSON.stringify(after).includes("secret"));
  const signedOut = loadDemoStore(TOPIC);
  signedOut.signedInStudentId = null;
  saveDemoStore(signedOut);
  assert.equal(patch({ firstName: "Sam" }).status, 401);
});

test("the handlers work on a store without the topic's records", () => {
  const empty = loadDemoStore(TOPIC);
  empty.announcements = [];
  empty.commentOnAnnouncements = [];
  signInSample(empty, 1);
  saveDemoStore(empty);
  const subjectId = empty.subjects[0].id;
  const res = call("GET", `/v1/announcements/subject/${subjectId}/student`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.data, []);
  assert.equal(
    call("POST", "/v1/reaction-on-announcements/toggle/student", {
      announcementId: "f".repeat(24),
      emoji: "👍",
    }).status,
    404,
  );
});
