// The app shell every topic needs: sign-in, the signed-in student, subjects
// (by class code, by id, a student's list) and notifications. Owned by the
// demo foundation: topic handler files do not register these patterns.
//
// "Signed in" is the store's signedInStudentId. Routes the real API guards
// with the student token answer 401 Unauthorized while it is null, as the
// real one does without a token.

import type {
  Student,
  StudentNotification,
  Subject,
} from "../../../interfaces";
// Type-only: the services load axios and the API client at run time.
import type {
  ResponseMarkAllAsReadStudentNotificationsService,
  ResponseMarkAsReadStudentNotificationService,
  ResponseGetStudentNotificationsService,
} from "../../../services/notification";
import type { ResponseGetSubjectByCodeService } from "../../../services/subject";
import { markGuideSeen } from "../../guide";
import type { DemoStore } from "../../store";
import type { DemoResponse, RouteFn } from "../router";
import {
  badRequest,
  bodyOf,
  forbidden,
  notFound,
  ok,
  unauthorized,
} from "../responses";

/** `data-guide` of a name tile on the pick-your-name page (components/signin/StudentGrid.tsx). */
export const PICK_STUDENT_GUIDE = "pick-student";

/** The signed-in student, or null. */
export function currentStudent(store: DemoStore): Student | null {
  return (
    store.students.find((student) => student.id === store.signedInStudentId) ??
    null
  );
}

/** The subject with its rosters, as both subject lookups return it. */
function subjectWithRosters(
  store: DemoStore,
  subject: Subject,
): ResponseGetSubjectByCodeService {
  return {
    ...subject,
    studentOnSubjects: store.studentOnSubjects
      .filter((row) => row.subjectId === subject.id)
      .sort((a, b) => Number(a.number) - Number(b.number)),
    teacherOnSubjects: store.teacherOnSubjects.filter(
      (row) => row.subjectId === subject.id,
    ),
  };
}

/** The real API's answer for a subject closed to students. */
function archived(): DemoResponse {
  return {
    status: 403,
    data: {
      message: "This subject is archived",
      error: "Forbidden",
      statusCode: 403,
      code: "SUBJECT_ARCHIVED",
    },
  };
}

type SubjectListRow = Subject & { status: "complete" | "uncomplete" };

export function registerShellRoutes(route: RouteFn): void {
  // services/auth.ts StudentSignInService. The Turnstile token is not asked
  // for in the demo; no sample student has a password.
  route("POST", "/v1/auth/student/sign-in", (req, _params, store) => {
    const { studentId } = bodyOf<{ studentId: string }>(req.body);
    if (typeof studentId !== "string") {
      return badRequest("studentId must be a mongodb id");
    }
    const student = store.students.find((row) => row.id === studentId);
    if (!student) return notFound("Student isn't found");
    store.signedInStudentId = student.id;
    // A name was tapped, so the pick-your-name page has been seen, however
    // quickly: the guide itself counts a tile only after it has stayed on
    // screen a moment (what-students-see, step 1).
    markGuideSeen(store, PICK_STUDENT_GUIDE);
    // Never stored anywhere: in demo mode the cookie helpers do nothing.
    return ok({ accessToken: "demo", refreshToken: "demo" });
  });

  // services/auth.ts StudentRefetchTokenService (never called in the demo:
  // the token logic is skipped; answered so nothing can fall through).
  route("POST", "/v1/auth/student/refresh-token", () =>
    ok({ accessToken: "demo" }),
  );

  // services/student.ts GetStudentService
  route("GET", "/v1/students/student/get-as-user", (_req, _params, store) => {
    const student = currentStudent(store);
    if (!student) return unauthorized();
    const data: Student = student;
    return ok(data);
  });

  // services/subject.ts GetSubjectByCodeService (public: no sign-in)
  route("GET", "/v1/subjects/code/:code", (_req, params, store) => {
    const code = params.code.toLowerCase();
    const subject = store.subjects.find((row) => row.code === code);
    if (!subject) return notFound("Subject not found");
    if (subject.isAchieved) return archived();
    return ok(subjectWithRosters(store, subject));
  });

  // services/subject.ts GetSubjectByIdService
  route(
    "GET",
    "/v1/subjects/student/subject/:subjectId",
    (_req, params, store) => {
      const student = currentStudent(store);
      if (!student) return unauthorized();
      const subject = store.subjects.find((row) => row.id === params.subjectId);
      if (!subject) return notFound("Subject not found");
      const data = subjectWithRosters(store, subject);
      if (!data.studentOnSubjects.some((row) => row.studentId === student.id)) {
        return forbidden("Forbidden access");
      }
      if (subject.isAchieved) return archived();
      return ok(data);
    },
  );

  // services/subject.ts GetSubjectFromStudentService
  route("GET", "/v1/subjects/student/:studentId", (req, params, store) => {
    const student = currentStudent(store);
    if (!student) return unauthorized();
    if (!store.students.some((row) => row.id === params.studentId)) {
      return notFound("Student not found");
    }
    if (student.id !== params.studentId) return forbidden("Forbidden access");
    const mine = new Set(
      store.studentOnSubjects
        .filter((row) => row.studentId === student.id)
        .map((row) => row.subjectId),
    );
    const year = req.query.educationYear;
    const data: SubjectListRow[] = store.subjects
      .filter(
        (subject) =>
          mine.has(subject.id) &&
          !subject.isAchieved &&
          (!year || subject.educationYear === year),
      )
      .map((subject) => {
        // "complete": every piece of work assigned to the student is handed in.
        const graded = new Set(
          store.assignments
            .filter(
              (assignment) =>
                assignment.subjectId === subject.id &&
                assignment.type !== "Material",
            )
            .map((assignment) => assignment.id),
        );
        const work = store.studentOnAssignments.filter(
          (row) =>
            row.studentId === student.id &&
            row.isAssigned &&
            graded.has(row.assignmentId),
        );
        const done = work.filter(
          (row) => row.status === "REVIEWD" || row.status === "SUBMITTED",
        );
        return {
          ...subject,
          status: work.length === done.length ? "complete" : "uncomplete",
        };
      });
    return ok(data);
  });

  // services/notification.ts
  route("GET", "/v1/notifications/student", (_req, _params, store) => {
    const student = currentStudent(store);
    if (!student) return unauthorized();
    const data: ResponseGetStudentNotificationsService = store.notifications
      .filter((row) => row.studentId === student.id)
      .sort((a, b) => String(b.createAt).localeCompare(String(a.createAt)));
    return ok(data);
  });
  route(
    "PATCH",
    "/v1/notifications/student/mark-as-read",
    (_req, _params, store) => {
      const student = currentStudent(store);
      if (!student) return unauthorized();
      let count = 0;
      for (const row of store.notifications) {
        if (row.studentId === student.id && !row.isRead) {
          row.isRead = true;
          count += 1;
        }
      }
      const data: ResponseMarkAllAsReadStudentNotificationsService = { count };
      return ok(data);
    },
  );
  route(
    "PATCH",
    "/v1/notifications/student/mark-as-read/:id",
    (_req, params, store) => {
      const student = currentStudent(store);
      if (!student) return unauthorized();
      const row: StudentNotification | undefined = store.notifications.find(
        (item) => item.id === params.id && item.studentId === student.id,
      );
      if (!row) return notFound("Notification not found");
      row.isRead = true;
      const data: ResponseMarkAsReadStudentNotificationService = row;
      return ok(data);
    },
  );
}
