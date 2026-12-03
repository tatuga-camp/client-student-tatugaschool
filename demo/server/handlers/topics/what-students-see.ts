// Fake-server routes owned by topic "what-students-see". Registered after
// shell.ts and readOnly.ts (demo/server/router.ts), so a pattern registered
// here replaces the read-only one. Routes are global: they answer in every
// topic's demo, so a handler must work for any store.
//
// Owned here (docs/demo-topics.md):
// - GET  /v1/announcements/subject/:subjectId/student (replaces the read-only
//   answer: the comment count is worked out from the comments, so adding or
//   deleting one shows on the card)
// - POST /v1/comment-on-announcements/student
// - DELETE /v1/comment-on-announcements/:id/student
// - POST /v1/reaction-on-announcements/toggle/student
// - PATCH /v1/students/student (the Me tab: name only; a password or a photo
//   is "Not available in the demo")
//
// Each mirrors servers/server-main-tatugaschool (comment-on-announcement,
// reaction-on-announcement and student services).

import type {
  Announcement,
  CommentOnAnnouncement,
  ReactionOnAnnouncement,
  Student,
} from "../../../../interfaces";
// Type-only: the services load axios and the API client at run time.
import type {
  RequestCreateAnnouncementCommentService,
  RequestToggleAnnouncementReactionService,
  ResponseCreateAnnouncementCommentService,
  ResponseDeleteAnnouncementCommentService,
  ResponseGetAnnouncementsBySubjectService,
  ResponseToggleAnnouncementReactionService,
} from "../../../../services/announcement";
import type { RequestUpdateStudentService } from "../../../../services/student";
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
import { enrolment, isDenied } from "../readOnly";
import { currentStudent } from "../shell";

/** The real API's answer for a change in a subject closed to students. */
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

/** An announcement as the API lists it: its comment count from the comments. */
function withCount(store: DemoStore, announcement: Announcement): Announcement {
  return {
    ...announcement,
    files: announcement.files ?? [],
    reactions: announcement.reactions ?? [],
    _count: {
      comments: store.commentOnAnnouncements.filter(
        (row) => row.announcementId === announcement.id,
      ).length,
    },
  };
}

/** Keeps the stored count in step after a comment is added or removed. */
function recount(store: DemoStore, announcement: Announcement): void {
  announcement._count = withCount(store, announcement)._count;
}

/** The signed-in student's active place in the announcement's subject, or the API's refusal. */
function enrolledFor(store: DemoStore, announcement: Announcement) {
  const student = currentStudent(store);
  if (!student) return { denied: unauthorized() };
  const row = store.studentOnSubjects.find(
    (item) =>
      item.subjectId === announcement.subjectId &&
      item.studentId === student.id &&
      item.isActive !== false,
  );
  if (!row) {
    return { denied: forbidden("You don't have permission to access") };
  }
  return { student, row };
}

const isSubjectArchived = (store: DemoStore, subjectId: string) =>
  store.subjects.find((subject) => subject.id === subjectId)?.isAchieved ===
  true;

const NAME_FIELDS = ["title", "firstName", "lastName"] as const;

export function registerWhatStudentsSeeRoutes(route: RouteFn): void {
  // services/announcement.ts GetAnnouncementsBySubjectService, newest first.
  route(
    "GET",
    "/v1/announcements/subject/:subjectId/student",
    (_req, params, store) => {
      const who = enrolment(store, params.subjectId);
      if (isDenied(who)) return who;
      const data: ResponseGetAnnouncementsBySubjectService = store.announcements
        .filter((row) => row.subjectId === who.subject.id)
        .sort((a, b) => b.createAt.localeCompare(a.createAt))
        .map((row) => withCount(store, row));
      return ok(data);
    },
  );

  // services/announcement.ts CreateAnnouncementCommentService
  route(
    "POST",
    "/v1/comment-on-announcements/student",
    (req, _params, store) => {
      if (!currentStudent(store)) return unauthorized();
      const body = bodyOf<RequestCreateAnnouncementCommentService>(req.body);
      if (typeof body.announcementId !== "string") {
        return badRequest("announcementId must be a mongodb id");
      }
      if (typeof body.content !== "string" || body.content.trim() === "") {
        return badRequest("content should not be empty");
      }
      const announcement = store.announcements.find(
        (row) => row.id === body.announcementId,
      );
      if (!announcement) return notFound("Announcement not found");
      const who = enrolledFor(store, announcement);
      if (who.denied) return who.denied;
      if (isSubjectArchived(store, announcement.subjectId)) return archived();
      const now = timestamp() as unknown as string;
      const comment: CommentOnAnnouncement = {
        id: newDemoId(),
        createAt: now,
        updateAt: now,
        content: body.content,
        title: who.row.title,
        firstName: who.row.firstName,
        lastName: who.row.lastName,
        photo: who.row.photo,
        blurHash: who.row.blurHash,
        number: who.row.number,
        announcementId: announcement.id,
        studentId: who.student.id,
        subjectId: announcement.subjectId,
        schoolId: announcement.schoolId,
      };
      store.commentOnAnnouncements.push(comment);
      recount(store, announcement);
      const data: ResponseCreateAnnouncementCommentService = comment;
      return created(data);
    },
  );

  // services/announcement.ts DeleteAnnouncementCommentService: only the
  // student's own comment.
  route(
    "DELETE",
    "/v1/comment-on-announcements/:commentOnAnnouncementId/student",
    (_req, params, store) => {
      const student = currentStudent(store);
      if (!student) return unauthorized();
      const comment = store.commentOnAnnouncements.find(
        (row) => row.id === params.commentOnAnnouncementId,
      );
      if (!comment) return notFound("Comment not found");
      if (comment.studentId !== student.id) {
        return forbidden("You don't have permission to access");
      }
      if (isSubjectArchived(store, comment.subjectId)) return archived();
      store.commentOnAnnouncements = store.commentOnAnnouncements.filter(
        (row) => row.id !== comment.id,
      );
      const announcement = store.announcements.find(
        (row) => row.id === comment.announcementId,
      );
      if (announcement) recount(store, announcement);
      const data: ResponseDeleteAnnouncementCommentService = comment;
      return ok(data);
    },
  );

  // services/announcement.ts ToggleAnnouncementReactionService: one reaction
  // per student per announcement. The same emoji again removes it, another
  // one switches it.
  route(
    "POST",
    "/v1/reaction-on-announcements/toggle/student",
    (req, _params, store) => {
      if (!currentStudent(store)) return unauthorized();
      const body = bodyOf<RequestToggleAnnouncementReactionService>(req.body);
      if (typeof body.announcementId !== "string") {
        return badRequest("announcementId must be a mongodb id");
      }
      if (typeof body.emoji !== "string" || body.emoji.trim() === "") {
        return badRequest("emoji should not be empty");
      }
      const announcement = store.announcements.find(
        (row) => row.id === body.announcementId,
      );
      if (!announcement) return notFound("Announcement not found");
      const who = enrolledFor(store, announcement);
      if (who.denied) return who.denied;
      if (isSubjectArchived(store, announcement.subjectId)) return archived();

      const reactions = announcement.reactions ?? [];
      const existing = reactions.find((row) => row.studentId === who.student.id);
      let data: ResponseToggleAnnouncementReactionService;
      if (existing && existing.emoji === body.emoji) {
        announcement.reactions = reactions.filter((row) => row !== existing);
        data = { action: "removed", reaction: null };
      } else if (existing) {
        existing.emoji = body.emoji;
        existing.updateAt = timestamp() as unknown as string;
        announcement.reactions = reactions;
        data = { action: "switched", reaction: existing };
      } else {
        const now = timestamp() as unknown as string;
        const reaction: ReactionOnAnnouncement = {
          id: newDemoId(),
          createAt: now,
          updateAt: now,
          emoji: body.emoji,
          firstName: who.row.firstName,
          photo: who.row.photo,
          announcementId: announcement.id,
          subjectId: announcement.subjectId,
          schoolId: announcement.schoolId,
          studentId: who.student.id,
        };
        announcement.reactions = [...reactions, reaction];
        data = { action: "added", reaction };
      }
      return created(data);
    },
  );

  // services/student.ts UpdateStudentService (Me tab). The student's name is
  // copied onto their rows in every subject, their work, their comments and
  // their points, as the real repository does. Sample students have no
  // password, and a new photo needs file storage: both are unavailable.
  route("PATCH", "/v1/students/student", (req, _params, store) => {
    const student = currentStudent(store);
    if (!student) return unauthorized();
    const request = bodyOf<RequestUpdateStudentService>(req.body);
    const patch = bodyOf<RequestUpdateStudentService["body"]>(request.body);
    const studentId = bodyOf<RequestUpdateStudentService["query"]>(
      request.query,
    ).studentId;
    if (typeof studentId !== "string") {
      return badRequest("studentId must be a mongodb id");
    }
    if (patch.photo && !patch.blurHash) {
      return badRequest("BlurHash is required for photo");
    }
    const target = store.students.find((row) => row.id === studentId);
    if (!target) return notFound("Student not found");
    if (target.id !== student.id) return forbidden("Forbidden access");
    if (patch.password !== undefined || patch.photo !== undefined) {
      return unavailable();
    }

    const names: Partial<Pick<Student, (typeof NAME_FIELDS)[number]>> = {};
    for (const key of NAME_FIELDS) {
      const value = patch[key];
      if (value === undefined) continue;
      if (typeof value !== "string") return badRequest(`${key} must be a string`);
      names[key] = value;
    }
    if (names.firstName !== undefined && names.firstName.trim() === "") {
      return badRequest("firstName should not be empty");
    }

    const now = timestamp();
    Object.assign(target, names, { updateAt: now });
    const copy = <T extends { studentId?: string }>(rows: T[]) => {
      for (const row of rows) {
        if (row.studentId === target.id) Object.assign(row, names);
      }
    };
    copy(store.studentOnSubjects);
    copy(store.studentOnAssignments);
    copy(store.commentOnAssignments);
    copy(store.commentOnAnnouncements);
    const data: Student = target;
    return ok(data);
  });
}
