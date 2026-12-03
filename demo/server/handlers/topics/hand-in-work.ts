// Fake-server routes owned by topic "hand-in-work". Registered after
// shell.ts and readOnly.ts (demo/server/router.ts), so a pattern registered
// here replaces the read-only one. Routes are global: they answer in every
// topic's demo, so a handler must work for any store.
//
// The student's own work, as the real API handles it
// (servers/server-main-tatugaschool, student-on-assignment,
// file-on-student-assignment and comment-assignment services):
// - PATCH /v1/student-on-assignments/student       turn in / take back
// - POST|PATCH /v1/file-on-student-assignments/student, DELETE …/:id/student
//   (TEXT and LINK items; a FILE needs storage: "Not available in the demo")
// - POST|PATCH /v1/comment-assignments/student, DELETE …/:id/student
// and one demo-only route for the panel's "Have the teacher grade it":
// - POST /demo/hand-in-work/teacher-review { studentOnAssignmentId }
//   (the real API has no /demo path, so it cannot clash).
//
// The read-only routes this topic may replace (the student's work list,
// items, comments, rubric score) already read the store: not replaced.

import { handInWorkLanguage } from "../../../../data/languages/demo/hand-in-work";
import type {
  CommentOnAssignment,
  FileOnStudentOnAssignment,
  StudentAssignmentContentType,
  StudentAssignmentStatus,
  StudentOnAssignment,
} from "../../../../interfaces";
// Type-only: the services load axios and the API client at run time.
import type {
  RequestCreateFileOnStudentAssignmentService,
  RequestUpdateFileOnStudentAssignmentService,
  RequestUpdateWorkService,
  ResponseGetFileOnStudentAssignmentService,
} from "../../../../services/assignment";
import type {
  RequestCreateCommentService,
  RequestUpdateCommentService,
  ResponseCreateCommentService,
  ResponseDeleteCommentService,
  ResponseUpdateCommentService,
} from "../../../../services/commentOnAssignment";
import type { DemoStore } from "../../../store";
import type { DemoResponse, RouteFn } from "../../router";
import {
  badRequest,
  bodyOf,
  created,
  forbidden,
  newDemoId,
  notFound,
  ok,
  timestamp,
  unauthorized,
  unavailable,
} from "../../responses";
import { ownWork } from "../readOnly";
import { currentStudent } from "../shell";

/** The demo-only route the "Have the teacher grade it" button calls. */
export const TEACHER_REVIEW_PATH = "/demo/hand-in-work/teacher-review";

// The server's limits (src/common/limits.ts).
const FILES_PER_WORK = 100;
const COMMENTS_PER_WORK = 1000;

const SUBJECT_ARCHIVED_MESSAGE = "Subject is archived. It is read-only.";
const NO_ACCESS = "You don't have permission to access";
const CONTENT_TYPES: StudentAssignmentContentType[] = ["FILE", "TEXT", "LINK"];
const STATUSES: StudentAssignmentStatus[] = [
  "PENDDING",
  "SUBMITTED",
  "REVIEWD",
  "IMPROVED",
];

/** The share of the maximum score the demo's teacher gives. */
const REVIEW_SHARE = 0.9;

function isArchived(store: DemoStore, subjectId: string): boolean {
  return (
    store.subjects.find((subject) => subject.id === subjectId)?.isAchieved ===
    true
  );
}

/** A stored upload (not text, not a link), as the server tells them apart. */
function isStoredUpload(file: { contentType?: string; type?: string }) {
  return file.contentType === "FILE" && file.type !== "link-url";
}

/** True when the teacher has written on this work. */
export function hasTeacherComment(
  store: DemoStore,
  studentOnAssignmentId: string,
): boolean {
  return store.commentOnAssignments.some(
    (comment) =>
      comment.studentOnAssignmentId === studentOnAssignmentId &&
      !comment.studentId &&
      !!comment.teacherOnSubjectId,
  );
}

/** A student's comment: the server leaves the teacher's fields empty. */
function studentComment(
  fields: Omit<CommentOnAssignment, "status" | "role">,
): CommentOnAssignment {
  return { ...fields, status: null, role: null } as unknown as CommentOnAssignment;
}

export function registerHandInWorkRoutes(route: RouteFn): void {
  // services/assignment.ts UpdateWorkService: Mark as done / Mark as not
  // done (and a video quiz's score). src/student-on-assignment
  // StudentOnAssignmentService.update with a student caller.
  route("PATCH", "/v1/student-on-assignments/student", (req, _p, store) => {
    const dto = bodyOf<RequestUpdateWorkService>(req.body);
    const id = dto.query?.studentOnAssignmentId;
    if (typeof id !== "string" || id === "") {
      return badRequest("query.studentOnAssignmentId must be a mongodb id");
    }
    const patch = bodyOf<RequestUpdateWorkService["body"]>(dto.body);
    if (patch.status !== undefined && !STATUSES.includes(patch.status)) {
      return badRequest("body.status must be a valid enum value");
    }
    const own = ownWork(store, id);
    if (own.denied) return own.denied;
    const work = own.work;
    const assignment = store.assignments.find(
      (row) => row.id === work.assignmentId,
    );
    if (!assignment) return notFound("Assignment not found");
    if (work.status === "REVIEWD") {
      return forbidden("You cannot update a reviewd assignment");
    }
    if (patch.score && patch.score > assignment.maxScore) {
      return badRequest("Score must be less than max score");
    }
    if (!work.isAssigned) {
      return forbidden("This student is not assigned in this assignment");
    }
    if (assignment.type === "Quiz") {
      return forbidden("Quiz answers are submitted through the quiz endpoints");
    }
    if (assignment.type !== "VideoQuiz" && patch.status === "REVIEWD") {
      return forbidden("You are not allowed to access this resource");
    }
    if (isArchived(store, work.subjectId)) {
      return forbidden(SUBJECT_ARCHIVED_MESSAGE);
    }

    const now = new Date().toISOString();
    if (typeof patch.body === "string") work.body = patch.body;
    if (assignment.type === "VideoQuiz" && typeof patch.score === "number") {
      work.score = patch.score;
    }
    if (patch.status !== undefined) work.status = patch.status;
    if (patch.status === "SUBMITTED") work.completedAt = now;
    if (patch.status === "REVIEWD") work.reviewdAt = now;
    if (patch.status === "PENDDING") {
      delete work.completedAt;
      delete work.reviewdAt;
    }
    work.updateAt = timestamp();
    const data: StudentOnAssignment = work;
    return ok(data);
  });

  // services/assignment.ts CreateFileOnStudentAssignmentService: a note
  // (TEXT) or a link (LINK). A FILE points at storage, which the demo has not.
  route("POST", "/v1/file-on-student-assignments/student", (req, _p, store) => {
    const dto = bodyOf<RequestCreateFileOnStudentAssignmentService>(req.body);
    let contentType = dto.contentType;
    const type = typeof dto.type === "string" ? dto.type : "";
    // An old client's link: FILE + "link-url".
    if (contentType === "FILE" && type === "link-url") contentType = "LINK";
    if (typeof dto.body !== "string" || dto.body === "") {
      return badRequest("body should not be empty");
    }
    if (!contentType || !CONTENT_TYPES.includes(contentType)) {
      return badRequest("contentType must be a valid enum value");
    }
    if (typeof dto.studentOnAssignmentId !== "string") {
      return badRequest("studentOnAssignmentId must be a mongodb id");
    }
    if (isStoredUpload({ contentType, type })) return unavailable();
    if (!currentStudent(store)) return unauthorized();
    const own = ownWork(store, dto.studentOnAssignmentId);
    if (own.denied) {
      return own.denied.status === 404
        ? notFound("Student on assignment not found")
        : own.denied.status === 403
          ? forbidden(NO_ACCESS)
          : own.denied;
    }
    const work = own.work;
    if (isArchived(store, work.subjectId)) {
      return forbidden(SUBJECT_ARCHIVED_MESSAGE);
    }
    const count = store.fileOnStudentOnAssignments.filter(
      (row) => row.studentOnAssignmentId === work.id,
    ).length;
    if (count + 1 > FILES_PER_WORK) {
      return badRequest(
        `Limit reached: this submission is full of files, links and notes (maximum ${FILES_PER_WORK})`,
      );
    }
    const now = timestamp();
    const file: FileOnStudentOnAssignment = {
      id: newDemoId(),
      createAt: now,
      updateAt: now,
      type,
      body: dto.body,
      contentType,
      name: typeof dto.name === "string" ? dto.name : null,
      size: Number(dto.size) || 0,
      subjectId: work.subjectId,
      schoolId: work.schoolId,
      studentOnAssignmentId: work.id,
    };
    store.fileOnStudentOnAssignments.push(file);
    return created(file);
  });

  // services/assignment.ts UpdateFileOnStudentAssignmentService: edit a note,
  // rename an item.
  route("PATCH", "/v1/file-on-student-assignments/student", (req, _p, store) => {
    const dto = bodyOf<RequestUpdateFileOnStudentAssignmentService>(req.body);
    if (!currentStudent(store)) return unauthorized();
    const file = store.fileOnStudentOnAssignments.find(
      (row) => row.id === dto.query?.id,
    );
    if (!file) return notFound("File not found");
    const own = ownWork(store, file.studentOnAssignmentId);
    if (own.denied) return forbidden(NO_ACCESS);
    if (isArchived(store, file.subjectId)) {
      return forbidden(SUBJECT_ARCHIVED_MESSAGE);
    }
    const patch = bodyOf<RequestUpdateFileOnStudentAssignmentService["body"]>(
      dto.body,
    );
    if (
      isStoredUpload(file) &&
      patch.body !== undefined &&
      patch.body !== file.body
    ) {
      return forbidden("You can only rename this file");
    }
    if (typeof patch.body === "string") file.body = patch.body;
    if (typeof patch.name === "string") file.name = patch.name;
    file.updateAt = timestamp();
    return ok(file);
  });

  // services/assignment.ts DeleteFileOnStudentAssignmentService
  route(
    "DELETE",
    "/v1/file-on-student-assignments/:fileOnStudentAssignmentId/student",
    (_req, params, store) => {
      if (!currentStudent(store)) return unauthorized();
      const index = store.fileOnStudentOnAssignments.findIndex(
        (row) => row.id === params.fileOnStudentAssignmentId,
      );
      const file = store.fileOnStudentOnAssignments[index];
      if (!file) return notFound("File not found");
      const own = ownWork(store, file.studentOnAssignmentId);
      if (own.denied) return forbidden(NO_ACCESS);
      const subject = store.subjects.find((row) => row.id === file.subjectId);
      if (subject?.isAchieved) return forbidden(SUBJECT_ARCHIVED_MESSAGE);
      if (subject?.allowStudentDeleteWork === false) {
        return forbidden(
          "Students are not allowed to delete files on this subject",
        );
      }
      store.fileOnStudentOnAssignments.splice(index, 1);
      const data: ResponseGetFileOnStudentAssignmentService[number] = file;
      return ok(data);
    },
  );

  // services/commentOnAssignment.ts CreateCommentService
  route("POST", "/v1/comment-assignments/student", (req, _p, store) => {
    const dto = bodyOf<RequestCreateCommentService>(req.body);
    if (typeof dto.content !== "string" || dto.content.trim() === "") {
      return badRequest("content should not be empty");
    }
    const student = currentStudent(store);
    if (!student) return unauthorized();
    // The real API skips the owner check here; the demo keeps to the
    // student's own work.
    const own = ownWork(store, String(dto.studentOnAssignmentId ?? ""));
    if (own.denied) {
      return own.denied.status === 404
        ? notFound("studentOnAssignment is not found")
        : own.denied;
    }
    const work = own.work;
    if (isArchived(store, work.subjectId)) {
      return forbidden(SUBJECT_ARCHIVED_MESSAGE);
    }
    const count = store.commentOnAssignments.filter(
      (row) => row.studentOnAssignmentId === work.id,
    ).length;
    if (count + 1 > COMMENTS_PER_WORK) {
      return badRequest(
        `Limit reached: this submission is full of comments (maximum ${COMMENTS_PER_WORK.toLocaleString("en-US")})`,
      );
    }
    const now = new Date().toISOString();
    // The real API stores the work's id as `studentId` here, which makes its
    // own owner check on delete fail; the demo stores the student's id.
    const data: ResponseCreateCommentService = studentComment({
      id: newDemoId(),
      createAt: now,
      updateAt: now,
      content: dto.content,
      title: work.title,
      firstName: work.firstName,
      lastName: work.lastName,
      photo: work.photo,
      subjectId: work.subjectId,
      schoolId: work.schoolId,
      studentId: student.id,
      studentOnAssignmentId: work.id,
    });
    store.commentOnAssignments.push(data);
    return created(data);
  });

  // services/commentOnAssignment.ts UpdateCommentService
  route("PATCH", "/v1/comment-assignments/student", (req, _p, store) => {
    const dto = bodyOf<RequestUpdateCommentService>(req.body);
    const student = currentStudent(store);
    if (!student) return unauthorized();
    const comment = store.commentOnAssignments.find(
      (row) => row.id === dto.query?.commentOnAssignmentId,
    );
    if (!comment) return notFound("Comment assignment is not found");
    if (comment.studentId !== student.id) return forbidden(NO_ACCESS);
    if (isArchived(store, comment.subjectId)) {
      return forbidden(SUBJECT_ARCHIVED_MESSAGE);
    }
    const patch = bodyOf<RequestUpdateCommentService["body"]>(dto.body);
    if (typeof patch.content === "string") comment.content = patch.content;
    comment.updateAt = new Date().toISOString();
    const data: ResponseUpdateCommentService = comment;
    return ok(data);
  });

  // services/commentOnAssignment.ts DeleteCommentService
  route(
    "DELETE",
    "/v1/comment-assignments/:commentOnAssignmentId/student",
    (_req, params, store) => {
      const student = currentStudent(store);
      if (!student) return unauthorized();
      const index = store.commentOnAssignments.findIndex(
        (row) => row.id === params.commentOnAssignmentId,
      );
      const comment = store.commentOnAssignments[index];
      if (!comment) return notFound("Comment assignment is not found");
      if (comment.studentId !== student.id) return forbidden(NO_ACCESS);
      if (isArchived(store, comment.subjectId)) {
        return forbidden(SUBJECT_ARCHIVED_MESSAGE);
      }
      store.commentOnAssignments.splice(index, 1);
      const data: ResponseDeleteCommentService = comment;
      return ok(data);
    },
  );

  // Demo only: the panel's "Have the teacher grade it". What a teacher's
  // review does on the real API (PATCH /v1/student-on-assignments with
  // REVIEWD and a score, then POST /v1/comment-assignments/teacher): the work
  // becomes REVIEWD with a score and one teacher comment. Pressing it again
  // changes nothing.
  route("POST", TEACHER_REVIEW_PATH, (req, _p, store): DemoResponse => {
    const dto = bodyOf<{ studentOnAssignmentId: string }>(req.body);
    const work = store.studentOnAssignments.find(
      (row) => row.id === dto.studentOnAssignmentId,
    );
    if (!work) return notFound("StudentOnAssignment not found");
    const assignment = store.assignments.find(
      (row) => row.id === work.assignmentId,
    );
    if (!assignment) return notFound("Assignment not found");
    if (work.status !== "SUBMITTED" && work.status !== "REVIEWD") {
      return badRequest("The work has not been turned in");
    }
    const now = new Date().toISOString();
    if (work.status !== "REVIEWD" || work.score === null) {
      work.status = "REVIEWD";
      work.score = Math.round(assignment.maxScore * REVIEW_SHARE);
      work.reviewdAt = now;
      work.updateAt = timestamp();
    }
    if (!hasTeacherComment(store, work.id)) {
      const teacher = store.teacherOnSubjects.find(
        (row) => row.subjectId === work.subjectId,
      );
      if (!teacher) return notFound("Teacher not found");
      const comment: CommentOnAssignment = {
        id: newDemoId(),
        createAt: now,
        updateAt: now,
        content: handInWorkLanguage.teacherComment(store.language),
        title: "Teacher",
        firstName: teacher.firstName,
        lastName: teacher.lastName,
        photo: teacher.photo,
        status: teacher.status,
        role: teacher.role,
        email: teacher.email,
        subjectId: work.subjectId,
        schoolId: work.schoolId,
        studentOnAssignmentId: work.id,
        teacherOnSubjectId: teacher.id,
        userId: teacher.userId,
      };
      store.commentOnAssignments.push(comment);
    }
    return ok(work);
  });
}
