// "Open but empty": the reads every screen of the subject app makes, answered
// from whatever the demo store holds (an empty list when it holds nothing), so
// no page shows an error screen or a stuck spinner. Nothing here writes.
//
// A topic that owns one of these patterns registers it again in its own file
// (demo/server/handlers/topics); the later registration wins. Saving on a
// page whose topic has not registered the write answers 501 "Not available
// in the demo" (no handler at all).

import type {
  RubricBreakdown,
  Student,
  StudentOnAssignment,
  Subject,
} from "../../../interfaces";
// Type-only: the services load axios and the API client at run time.
import type {
  ResponseGetAnnouncementCommentsService,
  ResponseGetAnnouncementsBySubjectService,
} from "../../../services/announcement";
import type {
  ResponseGetAssignmentsService,
  ResponseGetFileOnStudentAssignmentService,
  ResponseGetOverviewAssignmentService,
} from "../../../services/assignment";
import type { ResponseGetAttendanceTablesService } from "../../../services/attendance";
import type { ResponseGetCommentByStudentOnAssignmentService } from "../../../services/commentOnAssignment";
import type { DemoStore } from "../../store";
import type { DemoResponse, RouteFn } from "../router";
import {
  badRequest,
  forbidden,
  notFound,
  ok,
  unauthorized,
} from "../responses";
import { currentStudent } from "./shell";

type Enrolled = {
  student: Student;
  subject: Subject;
  studentOnSubjectId: string;
};

/**
 * The signed-in student and their place in the subject, or the answer the
 * real API gives instead: 401 with nobody signed in, 404 for an unknown
 * subject, 403 for a subject the student is not in.
 */
export function enrolment(
  store: DemoStore,
  subjectId: string,
): Enrolled | DemoResponse {
  const student = currentStudent(store);
  if (!student) return unauthorized();
  const subject = store.subjects.find((row) => row.id === subjectId);
  if (!subject) return notFound("Subject not found");
  const row = store.studentOnSubjects.find(
    (item) => item.subjectId === subjectId && item.studentId === student.id,
  );
  if (!row) return forbidden("Student not enrolled in this subject");
  return { student, subject, studentOnSubjectId: row.id };
}

export function isDenied(
  value: Enrolled | DemoResponse,
): value is DemoResponse {
  return "status" in value;
}

type OwnWork =
  | { work: StudentOnAssignment; denied?: undefined }
  | { work?: undefined; denied: DemoResponse };

/**
 * The signed-in student's own work row, or (`denied`) the real API's
 * refusal: 401, 404 for an unknown row, 403 for another student's.
 */
export function ownWork(
  store: DemoStore,
  studentOnAssignmentId: string,
): OwnWork {
  const student = currentStudent(store);
  if (!student) return { denied: unauthorized() };
  const work = store.studentOnAssignments.find(
    (row) => row.id === studentOnAssignmentId,
  );
  if (!work) return { denied: notFound("StudentOnAssignment not found") };
  if (work.studentId !== student.id) {
    return { denied: forbidden("Forbidden access") };
  }
  return { work };
}

export function registerReadOnlyRoutes(route: RouteFn): void {
  // services/assignment.ts GetAssignmentsService: published work that is
  // assigned to the student, each with the student's own row.
  route(
    "GET",
    "/v1/assignments/student/subject/:subjectId",
    (_req, params, store) => {
      const who = enrolment(store, params.subjectId);
      if (isDenied(who)) return who;
      const mine = store.studentOnAssignments.filter(
        (row) => row.studentId === who.student.id && row.isAssigned,
      );
      const data: ResponseGetAssignmentsService = [];
      for (const assignment of store.assignments) {
        if (assignment.subjectId !== who.subject.id) continue;
        if (assignment.status !== "Published") continue;
        const studentOnAssignment = mine.find(
          (row) => row.assignmentId === assignment.id,
        );
        if (!studentOnAssignment) continue;
        data.push({
          ...assignment,
          files: store.fileOnAssignments.filter(
            (file) => file.assignmentId === assignment.id,
          ),
          questions: [],
          studentOnAssignment,
        });
      }
      data.sort((a, b) => a.order - b.order);
      return ok(data);
    },
  );

  // services/assignment.ts GetOverviewAssignmentService (Progress tab: scores).
  route(
    "GET",
    "/v1/assignments/subject/:subjectId/student/:studentId/overview",
    (_req, params, store) => {
      const who = enrolment(store, params.subjectId);
      if (isDenied(who)) return who;
      if (who.student.id !== params.studentId) {
        return forbidden("You are not allow to access other student");
      }
      const assignments: ResponseGetOverviewAssignmentService["assignments"] =
        [];
      for (const assignment of store.assignments) {
        if (assignment.subjectId !== who.subject.id) continue;
        if (assignment.status !== "Published") continue;
        if (assignment.type !== "Assignment" && assignment.type !== "Quiz") {
          continue;
        }
        const studentOnAssignment = store.studentOnAssignments.find(
          (row) =>
            row.assignmentId === assignment.id &&
            row.studentId === who.student.id,
        );
        // The real API leaves the key out for work never assigned to them.
        assignments.push({
          assignment,
          studentOnAssignment: studentOnAssignment as NonNullable<
            typeof studentOnAssignment
          >,
        });
      }
      const data: ResponseGetOverviewAssignmentService = {
        grade:
          store.grades.find((row) => row.subjectId === who.subject.id) ?? null,
        assignments,
        scoreOnSubjects: store.scoreOnSubjects
          .filter((row) => row.subjectId === who.subject.id && !row.isDeleted)
          .map((scoreOnSubject) => ({
            scoreOnSubject,
            students: store.scoreOnStudents.filter(
              (row) =>
                row.scoreOnSubjectId === scoreOnSubject.id &&
                row.studentOnSubjectId === who.studentOnSubjectId,
            ),
          })),
      };
      return ok(data);
    },
  );

  // services/assignment.ts GetFileOnStudentAssignmentService: what the
  // student has put in their work so far.
  route(
    "GET",
    "/v1/file-on-student-assignments/student-on-assignment/:studentOnAssignmentId/student",
    (_req, params, store) => {
      const own = ownWork(store, params.studentOnAssignmentId);
      if (own.denied) return own.denied;
      const data: ResponseGetFileOnStudentAssignmentService =
        store.fileOnStudentOnAssignments.filter(
          (row) => row.studentOnAssignmentId === params.studentOnAssignmentId,
        );
      return ok(data);
    },
  );

  // services/commentOnAssignment.ts GetCommentByStudentOnAssignmentService
  route(
    "GET",
    "/v1/comment-assignments/studentOnAssignmentId/:studentOnAssignmentId/student",
    (_req, params, store) => {
      const own = ownWork(store, params.studentOnAssignmentId);
      if (own.denied) return own.denied;
      const data: ResponseGetCommentByStudentOnAssignmentService =
        store.commentOnAssignments
          .filter(
            (row) => row.studentOnAssignmentId === params.studentOnAssignmentId,
          )
          .sort((a, b) => a.createAt.localeCompare(b.createAt));
      return ok(data);
    },
  );

  // services/assignment.ts GetStudentRubricBreakdownService: no sample work
  // is graded with a rubric.
  route(
    "GET",
    "/v1/rubric-scores/student-on-assignment/:studentOnAssignmentId/student",
    (_req, params, store) => {
      const own = ownWork(store, params.studentOnAssignmentId);
      if (own.denied) return own.denied;
      const work = own.work;
      const assignment = store.assignments.find(
        (row) => row.id === work.assignmentId,
      );
      const data: RubricBreakdown = {
        studentOnAssignmentId: work.id,
        finalScore: work.score,
        maxScore: assignment?.maxScore ?? null,
        rubric: null,
      };
      return ok(data);
    },
  );

  // services/announcement.ts GetAnnouncementsBySubjectService, newest first.
  route(
    "GET",
    "/v1/announcements/subject/:subjectId/student",
    (_req, params, store) => {
      const who = enrolment(store, params.subjectId);
      if (isDenied(who)) return who;
      const data: ResponseGetAnnouncementsBySubjectService = store.announcements
        .filter((row) => row.subjectId === who.subject.id)
        .sort((a, b) => b.createAt.localeCompare(a.createAt));
      return ok(data);
    },
  );

  // services/announcement.ts GetAnnouncementCommentsService, oldest first.
  route(
    "GET",
    "/v1/comment-on-announcements/announcement/:announcementId/student",
    (_req, params, store) => {
      if (!currentStudent(store)) return unauthorized();
      const announcement = store.announcements.find(
        (row) => row.id === params.announcementId,
      );
      if (!announcement) return notFound("Announcement not found");
      const data: ResponseGetAnnouncementCommentsService =
        store.commentOnAnnouncements
          .filter((row) => row.announcementId === announcement.id)
          .sort((a, b) => a.createAt.localeCompare(b.createAt));
      return ok(data);
    },
  );

  // services/attendance.ts GetAttendanceTablesService (Progress tab:
  // attendance): every table of the subject with the student's own marks.
  route(
    "GET",
    "/v1/attendance-tables/student/:studentId/subject/:subjectId",
    (_req, params, store) => {
      const who = enrolment(store, params.subjectId);
      if (isDenied(who)) return who;
      if (who.student.id !== params.studentId) {
        return forbidden("You don't have access to this student");
      }
      const data: ResponseGetAttendanceTablesService = store.attendanceTables
        .filter((table) => table.subjectId === who.subject.id)
        .map(({ statusLists, ...table }) => ({
          ...table,
          rows: store.attendanceRows.filter(
            (row) => row.attendanceTableId === table.id,
          ),
          attendances: store.attendances.filter(
            (row) =>
              row.attendanceTableId === table.id &&
              row.studentOnSubjectId === who.studentOnSubjectId,
          ),
          statusLists,
        }));
      return ok(data);
    },
  );

  // services/career.ts GetMyCareerSuggestionService: the sample has no skill
  // data, which the Me tab shows as its own "not enough data yet" state.
  route("GET", "/v1/careers/student/suggest", (_req, _params, store) => {
    if (!currentStudent(store)) return unauthorized();
    return badRequest("Data is not enough to give a suggestion");
  });
}
