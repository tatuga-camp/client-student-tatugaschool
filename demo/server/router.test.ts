// The fake server's shell and read-only answers: what every topic's pages
// load. Topic-owned routes are tested next to their topic (demo/topics).

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type {
  Announcement,
  Assignment,
  StudentNotification,
  StudentOnAssignment,
} from "../../interfaces";
import { newDemoId } from "../ids";
import { DEMO_CLASS_CODE, enterDemo, exitDemo } from "../mode";
import {
  sampleSubjectOf,
  seedSampleSubject,
  signInSample,
} from "../seeds/sampleSubject";
import {
  DemoStore,
  loadDemoStore,
  resetDemoStore,
  saveDemoStore,
} from "../store";
import { installTestWindow, removeTestWindow } from "../testWindow";
import { DEMO_UNAVAILABLE_MESSAGE, timestamp } from "./responses";
import { DemoMethod, handleDemoRequest } from "./router";

const TOPIC = "what-students-see";

beforeEach(() => {
  installTestWindow();
  enterDemo(TOPIC, "en");
  resetDemoStore(TOPIC);
  // The bare sample: these tests add their own records, whatever the
  // topic's seed holds (demo/seeds/what-students-see.ts).
  saveDemoStore(seedSampleSubject(TOPIC, "en"));
});

afterEach(() => {
  exitDemo();
  removeTestWindow();
});

function call(
  method: DemoMethod,
  path: string,
  body: unknown = undefined,
  query: Record<string, string> = {},
) {
  return handleDemoRequest({ method, path, query, body });
}

/** Changes the kept store. */
function change(edit: (store: DemoStore) => void): DemoStore {
  const store = loadDemoStore(TOPIC);
  edit(store);
  saveDemoStore(store);
  return store;
}

const signIn = (number = 1) =>
  change((store) => void signInSample(store, number));

function addAssignment(
  store: DemoStore,
  patch: Partial<Assignment> = {},
): Assignment {
  const { subject } = sampleSubjectOf(store);
  const assignment: Assignment = {
    id: newDemoId(),
    createAt: timestamp(),
    updateAt: timestamp(),
    title: "Homework 1",
    description: "",
    maxScore: 10,
    weight: null,
    beginDate: new Date().toISOString(),
    subjectId: subject.id,
    order: store.assignments.length + 1,
    schoolId: store.schoolId,
    status: "Published",
    type: "Assignment",
    tags: [],
    ...patch,
  };
  store.assignments.push(assignment);
  return assignment;
}

function assign(
  store: DemoStore,
  assignment: Assignment,
  number: number,
  patch: Partial<StudentOnAssignment> = {},
): StudentOnAssignment {
  const row = sampleSubjectOf(store).studentOnSubjects[number - 1];
  const work: StudentOnAssignment = {
    id: newDemoId(),
    createAt: timestamp(),
    updateAt: timestamp(),
    title: row.title,
    firstName: row.firstName,
    lastName: row.lastName,
    photo: row.photo,
    number: row.number,
    score: null,
    body: "",
    isAssigned: true,
    status: "PENDDING",
    studentId: row.studentId,
    assignmentId: assignment.id,
    studentOnSubjectId: row.id,
    schoolId: store.schoolId,
    subjectId: assignment.subjectId,
    ...patch,
  };
  store.studentOnAssignments.push(work);
  return work;
}

test("an unknown route answers 501, whatever the method, and nothing is kept", () => {
  const before = JSON.stringify(loadDemoStore(TOPIC));
  for (const method of ["GET", "POST", "PATCH", "PUT", "DELETE"] as const) {
    const response = call(method, "/v1/no/such/route");
    assert.equal(response.status, 501);
    assert.equal(
      (response.data as { message: string }).message,
      DEMO_UNAVAILABLE_MESSAGE,
    );
  }
  assert.equal(JSON.stringify(loadDemoStore(TOPIC)), before);
});

test("outside demo mode the fake server answers nothing", () => {
  exitDemo();
  assert.equal(call("GET", `/v1/subjects/code/${DEMO_CLASS_CODE}`).status, 501);
});

test("subject by class code: public, with both rosters; other codes are not found", () => {
  const response = call("GET", `/v1/subjects/code/${DEMO_CLASS_CODE}`);
  assert.equal(response.status, 200);
  const data = response.data as {
    code: string;
    title: string;
    studentOnSubjects: { number: string; studentId: string }[];
    teacherOnSubjects: unknown[];
  };
  assert.equal(data.code, DEMO_CLASS_CODE);
  assert.equal(data.title, "Science");
  assert.deepEqual(
    data.studentOnSubjects.map((row) => row.number),
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
  );
  assert.equal(data.teacherOnSubjects.length, 1);
  // Uppercase as the boxes show it, and a full URL as the service sends it.
  assert.equal(call("GET", "/v1/subjects/code/TATUGA").status, 200);
  assert.equal(
    call("GET", `https://api.example.com/v1/subjects/code/${DEMO_CLASS_CODE}`)
      .status,
    200,
  );
  assert.equal(call("GET", "/v1/subjects/code/a1b2c3").status, 404);
});

test("the student's routes answer 401 until somebody is signed in", () => {
  const { subject, students } = sampleSubjectOf(loadDemoStore(TOPIC));
  for (const path of [
    "v1/students/student/get-as-user",
    `v1/subjects/student/subject/${subject.id}`,
    `v1/subjects/student/${students[0].id}`,
    `v1/assignments/student/subject/${subject.id}`,
    `/v1/assignments/subject/${subject.id}/student/${students[0].id}/overview`,
    `/v1/announcements/subject/${subject.id}/student`,
    `v1/attendance-tables/student/${students[0].id}/subject/${subject.id}`,
    "/v1/notifications/student",
    "v1/careers/student/suggest",
  ]) {
    assert.equal(call("GET", path).status, 401, path);
  }
});

test("sign-in: picking a name signs that student in, in the store only", () => {
  const { students } = sampleSubjectOf(loadDemoStore(TOPIC));
  assert.equal(call("POST", "/v1/auth/student/sign-in", {}).status, 400);
  assert.equal(
    call("POST", "/v1/auth/student/sign-in", { studentId: newDemoId() }).status,
    404,
  );
  const response = call("POST", "/v1/auth/student/sign-in", {
    studentId: students[3].id,
    turnstileToken: undefined,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(response.data as object).sort(), [
    "accessToken",
    "refreshToken",
  ]);
  assert.equal(loadDemoStore(TOPIC).signedInStudentId, students[3].id);
  const me = call("GET", "v1/students/student/get-as-user");
  assert.equal(me.status, 200);
  assert.equal((me.data as { id: string }).id, students[3].id);
  // A JSON string body, as a keepalive fetch would send it.
  call(
    "POST",
    "/v1/auth/student/sign-in",
    JSON.stringify({ studentId: students[0].id }),
  );
  assert.equal(loadDemoStore(TOPIC).signedInStudentId, students[0].id);
});

test("subject by id and the student's subject list", () => {
  const store = signIn(2);
  const { subject, students } = sampleSubjectOf(store);
  const byId = call("GET", `v1/subjects/student/subject/${subject.id}`);
  assert.equal(byId.status, 200);
  assert.equal(
    (byId.data as { studentOnSubjects: unknown[] }).studentOnSubjects.length,
    10,
  );
  assert.equal(
    call("GET", `v1/subjects/student/subject/${newDemoId()}`).status,
    404,
  );

  const list = call("GET", `v1/subjects/student/${students[1].id}`, undefined, {
    educationYear: subject.educationYear,
  });
  assert.equal(list.status, 200);
  assert.deepEqual(
    (list.data as { id: string; status: string }[]).map((row) => [
      row.id,
      row.status,
    ]),
    [[subject.id, "complete"]],
  );
  // Another term: none. No term: every term.
  assert.deepEqual(
    call("GET", `v1/subjects/student/${students[1].id}`, undefined, {
      educationYear: "2/1999",
    }).data,
    [],
  );
  assert.equal(
    (call("GET", `v1/subjects/student/${students[1].id}`).data as unknown[])
      .length,
    1,
  );
  // Somebody else's list is refused.
  assert.equal(
    call("GET", `v1/subjects/student/${students[0].id}`).status,
    403,
  );
  // Work not handed in makes the subject "uncomplete".
  change((s) => assign(s, addAssignment(s), 2));
  assert.equal(
    (
      call("GET", `v1/subjects/student/${students[1].id}`).data as {
        status: string;
      }[]
    )[0].status,
    "uncomplete",
  );
});

test("an archived subject is closed: 403 with the SUBJECT_ARCHIVED code", () => {
  const store = signIn(1);
  change((s) => {
    s.subjects[0].isAchieved = true;
  });
  const byId = call(
    "GET",
    `v1/subjects/student/subject/${store.subjects[0].id}`,
  );
  assert.equal(byId.status, 403);
  assert.equal((byId.data as { code: string }).code, "SUBJECT_ARCHIVED");
  assert.equal(call("GET", `/v1/subjects/code/${DEMO_CLASS_CODE}`).status, 403);
});

test("assignments: only published work assigned to the signed-in student, with their own row", () => {
  signIn(1);
  let mine = "";
  const store = change((s) => {
    const published = addAssignment(s, { title: "Mine" });
    mine = assign(s, published, 1).id;
    assign(s, published, 2);
    assign(s, addAssignment(s, { title: "Draft", status: "Draft" }), 1);
    assign(s, addAssignment(s, { title: "Not for me" }), 2);
    assign(s, addAssignment(s, { title: "Unassigned" }), 1, {
      isAssigned: false,
    });
  });
  const response = call(
    "GET",
    `v1/assignments/student/subject/${store.subjects[0].id}`,
  );
  assert.equal(response.status, 200);
  const data = response.data as {
    title: string;
    files: unknown[];
    questions: unknown[];
    studentOnAssignment: { id: string };
  }[];
  assert.deepEqual(
    data.map((row) => row.title),
    ["Mine"],
  );
  assert.equal(data[0].studentOnAssignment.id, mine);
  assert.deepEqual(data[0].files, []);
  assert.deepEqual(data[0].questions, []);

  // The work's files, comments and rubric: empty, and only the owner's.
  for (const path of [
    `v1/file-on-student-assignments/student-on-assignment/${mine}/student`,
    `/v1/comment-assignments/studentOnAssignmentId/${mine}/student`,
  ]) {
    assert.deepEqual(call("GET", path).data, [], path);
  }
  const rubric = call(
    "GET",
    `v1/rubric-scores/student-on-assignment/${mine}/student`,
  );
  assert.deepEqual(rubric.data, {
    studentOnAssignmentId: mine,
    finalScore: null,
    maxScore: 10,
    rubric: null,
  });
  const other = store.studentOnAssignments.find(
    (row) => row.id !== mine && row.number === "2",
  );
  assert.equal(
    call(
      "GET",
      `v1/file-on-student-assignments/student-on-assignment/${other?.id}/student`,
    ).status,
    403,
  );
  assert.equal(
    call(
      "GET",
      `v1/file-on-student-assignments/student-on-assignment/${newDemoId()}/student`,
    ).status,
    404,
  );
});

test("overview: the grade ranges, graded work and point items of the subject", () => {
  const store = signIn(1);
  const { subject, students } = sampleSubjectOf(store);
  change((s) => {
    assign(s, addAssignment(s), 1, { status: "REVIEWD", score: 8 });
    addAssignment(s, { title: "Reading", type: "Material" });
  });
  const response = call(
    "GET",
    `/v1/assignments/subject/${subject.id}/student/${students[0].id}/overview`,
  );
  assert.equal(response.status, 200);
  const data = response.data as {
    grade: { gradeRules: unknown[] } | null;
    assignments: {
      assignment: { title: string };
      studentOnAssignment?: { score: number };
    }[];
    scoreOnSubjects: {
      scoreOnSubject: { title: string };
      students: unknown[];
    }[];
  };
  assert.equal(data.grade?.gradeRules.length, 8);
  assert.deepEqual(
    data.assignments.map((row) => row.assignment.title),
    ["Homework 1"],
  );
  assert.equal(data.assignments[0].studentOnAssignment?.score, 8);
  assert.equal(data.scoreOnSubjects.length, 5);
  assert.deepEqual(data.scoreOnSubjects[0].students, []);
  assert.equal(
    call(
      "GET",
      `/v1/assignments/subject/${subject.id}/student/${students[1].id}/overview`,
    ).status,
    403,
  );
});

test("attendance tables: the default table with its statuses, no marks yet", () => {
  const store = signIn(1);
  const { subject, students } = sampleSubjectOf(store);
  const response = call(
    "GET",
    `v1/attendance-tables/student/${students[0].id}/subject/${subject.id}`,
  );
  assert.equal(response.status, 200);
  const data = response.data as {
    title: string;
    statusLists: { title: string }[];
    rows: unknown[];
    attendances: unknown[];
  }[];
  assert.equal(data.length, 1);
  assert.deepEqual(
    data[0].statusLists.map((status) => status.title),
    ["Present", "Late", "Sick", "Absent", "Holiday"],
  );
  assert.deepEqual(data[0].rows, []);
  assert.deepEqual(data[0].attendances, []);
  assert.equal(
    call(
      "GET",
      `v1/attendance-tables/student/${students[1].id}/subject/${subject.id}`,
    ).status,
    403,
  );
});

test("announcements and their comments: store-backed, newest first", () => {
  const store = signIn(1);
  const { subject, teacher } = sampleSubjectOf(store);
  const make = (title: string, createAt: string): Announcement => ({
    id: newDemoId(),
    createAt,
    updateAt: createAt,
    title,
    content: "<p>Hello</p>",
    firstName: teacher?.firstName ?? "",
    lastName: teacher?.lastName ?? "",
    userId: teacher?.userId ?? "",
    subjectId: subject.id,
    schoolId: store.schoolId,
    files: [],
    reactions: [],
    _count: { comments: 0 },
  });
  assert.deepEqual(
    call("GET", `/v1/announcements/subject/${subject.id}/student`).data,
    [],
  );
  let first = "";
  change((s) => {
    const old = make("Old", "2026-01-01T00:00:00.000Z");
    first = old.id;
    s.announcements.push(old, make("New", "2026-02-01T00:00:00.000Z"));
  });
  const list = call("GET", `/v1/announcements/subject/${subject.id}/student`);
  assert.deepEqual(
    (list.data as { title: string }[]).map((row) => row.title),
    ["New", "Old"],
  );
  assert.deepEqual(
    call("GET", `/v1/comment-on-announcements/announcement/${first}/student`)
      .data,
    [],
  );
  assert.equal(
    call(
      "GET",
      `/v1/comment-on-announcements/announcement/${newDemoId()}/student`,
    ).status,
    404,
  );
});

test("notifications: the student's own, and marking them read", () => {
  const store = signIn(1);
  const { subject, students } = sampleSubjectOf(store);
  const make = (studentId: string, createAt: string): StudentNotification => ({
    id: newDemoId(),
    createAt,
    studentId,
    actorName: "Demo Teacher",
    actorId: newDemoId(),
    actorImage: "",
    type: "NEW_ANNOUNCEMENT",
    message: "A new announcement",
    link: `/subject/${subject.id}`,
    isRead: false,
    schoolId: store.schoolId,
    subjectId: subject.id,
  });
  assert.deepEqual(call("GET", "/v1/notifications/student").data, []);
  let ids: string[] = [];
  change((s) => {
    const mine = [
      make(students[0].id, "2026-01-01T00:00:00.000Z"),
      make(students[0].id, "2026-02-01T00:00:00.000Z"),
    ];
    ids = mine.map((row) => row.id);
    s.notifications.push(
      ...mine,
      make(students[1].id, "2026-03-01T00:00:00.000Z"),
    );
  });
  const list = call("GET", "/v1/notifications/student").data as {
    id: string;
  }[];
  assert.deepEqual(
    list.map((row) => row.id),
    [ids[1], ids[0]],
  );

  const one = call("PATCH", `/v1/notifications/student/mark-as-read/${ids[0]}`);
  assert.equal(one.status, 200);
  assert.equal((one.data as { isRead: boolean }).isRead, true);
  assert.deepEqual(
    call("PATCH", "/v1/notifications/student/mark-as-read").data,
    { count: 1 },
  );
  assert.deepEqual(
    call("PATCH", "/v1/notifications/student/mark-as-read").data,
    { count: 0 },
  );
  // The other student's stays unread.
  assert.equal(
    loadDemoStore(TOPIC).notifications.filter((row) => !row.isRead).length,
    1,
  );
});

test("career suggestions: the real API's not-enough-data answer", () => {
  signIn(1);
  const response = call("GET", "v1/careers/student/suggest");
  assert.equal(response.status, 400);
  assert.equal(
    (response.data as { message: string }).message,
    "Data is not enough to give a suggestion",
  );
});

test("saving on a page no topic owns yet is not available", () => {
  signIn(1);
  for (const [method, path] of [
    ["POST", "/v1/push/subscribe/student"],
    ["GET", "/v1/google-storage/get-signURL/student"],
    ["GET", "v1/student/quiz/abc"],
    ["POST", "/v1/word-clouds/abc/answer/student"],
  ] as const) {
    assert.equal(call(method, path, {}).status, 501, path);
  }
});
