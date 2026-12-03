// Topic "hand-in-work": How students hand in work. Starts signed in as the
// sample's first student on the subject page: open Homework 1, write an
// answer, turn it in, press "Have the teacher grade it" in the panel, then
// see the score and the teacher's comment.

import { handInWorkLanguage as t } from "../../data/languages/demo/hand-in-work";
import { isLinkFile } from "../../interfaces";
import type { Assignment, StudentOnAssignment } from "../../interfaces";
import type { DemoStep, DemoTopic } from "../guide";
import { sampleSubjectUrl } from "../seeds/sampleSubject";
import {
  TEACHER_REVIEW_PATH,
  hasTeacherComment,
} from "../server/handlers/topics/hand-in-work";
import type { DemoStore } from "../store";

/** Homework 1: the sample subject's first piece of work (Assignment type). */
export function homeworkOf(store: DemoStore): Assignment | null {
  const subjectId = store.subjects[0]?.id;
  return (
    store.assignments.find(
      (row) => row.subjectId === subjectId && row.type === "Assignment",
    ) ?? null
  );
}

/** The signed-in student's own work on Homework 1, or null. */
export function homeworkWorkOf(store: DemoStore): StudentOnAssignment | null {
  const homework = homeworkOf(store);
  if (!homework || !store.signedInStudentId) return null;
  return (
    store.studentOnAssignments.find(
      (row) =>
        row.assignmentId === homework.id &&
        row.studentId === store.signedInStudentId,
    ) ?? null
  );
}

/** The work holds a written answer: a note (TEXT) or a link. */
export function hasAnswer(store: DemoStore): boolean {
  const work = homeworkWorkOf(store);
  if (!work) return false;
  return store.fileOnStudentOnAssignments.some(
    (file) =>
      file.studentOnAssignmentId === work.id &&
      (file.contentType === "TEXT" || isLinkFile(file)),
  );
}

/** Turned in (and still counts once the teacher has reviewed it). */
export function isTurnedIn(store: DemoStore): boolean {
  const status = homeworkWorkOf(store)?.status;
  return status === "SUBMITTED" || status === "REVIEWD";
}

/** Reviewed with a score and a comment from the teacher. */
export function isGraded(store: DemoStore): boolean {
  const work = homeworkWorkOf(store);
  return (
    !!work &&
    work.status === "REVIEWD" &&
    work.score !== null &&
    hasTeacherComment(store, work.id)
  );
}

// data-guide names on the student screens (components/classwork,
// components/home, components/assignment).
export const GUIDE = {
  /** A classwork card (Classwork tab) or an Up next row (Home tab). */
  card: "assignment-card",
  /** The title card at the top of an assignment's page. */
  title: "assignment-title",
  /** Your work: the peek's Add work button. */
  addWork: "add-work",
  /** Your work: the Note choice among the ways to add work. */
  addNote: "add-work-note",
  /** The note sheet's Save button. */
  noteSave: "note-save",
  /** The link sheet's Add button. */
  linkAdd: "link-add",
  /** Mark as done (the peek's and the open sheet's). */
  markDone: "mark-done",
  /** The turned-in screen's Back to classwork. */
  celebrationBack: "turned-in-back",
  /** The score card of reviewed work. */
  reviewed: "reviewed-card",
} as const;

const steps: DemoStep[] = [
  {
    id: "open-homework",
    kind: "seen",
    seen: GUIDE.title,
    target: [GUIDE.card, "tab-classwork"],
    title: t.stepOpenTitle,
    body: t.stepOpenBody,
  },
  {
    id: "write-answer",
    kind: "data",
    target: [
      GUIDE.noteSave,
      GUIDE.linkAdd,
      GUIDE.addNote,
      GUIDE.addWork,
      GUIDE.card,
      // On a tab that does not list the work (Progress, Me, Subjects).
      "tab-classwork",
    ],
    title: t.stepAnswerTitle,
    body: t.stepAnswerBody,
    isDone: (store) => hasAnswer(store),
  },
  {
    id: "turn-in",
    kind: "data",
    target: [GUIDE.markDone, GUIDE.card, "tab-classwork"],
    title: t.stepTurnInTitle,
    body: t.stepTurnInBody,
    isDone: (store) => isTurnedIn(store),
  },
  {
    id: "teacher-grades",
    kind: "data",
    target: null,
    title: t.stepGradeTitle,
    body: t.stepGradeBody,
    isDone: (store) => isGraded(store),
    action: {
      label: t.gradeButton,
      requests: (store) => {
        const work = homeworkWorkOf(store);
        return work
          ? [
              {
                method: "POST",
                path: TEACHER_REVIEW_PATH,
                body: { studentOnAssignmentId: work.id },
              },
            ]
          : [];
      },
    },
  },
  {
    id: "see-score",
    kind: "seen",
    seen: GUIDE.reviewed,
    target: [GUIDE.celebrationBack, GUIDE.reviewed, GUIDE.card, "tab-classwork"],
    title: t.stepSeeTitle,
    body: t.stepSeeBody,
  },
];

export const handInWorkTopic: DemoTopic = {
  id: "hand-in-work",
  title: t.topicTitle,
  steps,
  startUrl: (store) => sampleSubjectUrl(store),
  finishTitle: t.finishTitle,
  finishBody: t.finishBody,
};
