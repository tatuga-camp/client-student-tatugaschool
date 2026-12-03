// Seed for topic "hand-in-work": the shared sample subject with its first
// student signed in, and one piece of work, "Homework 1", assigned to every
// student of the class with nothing handed in yet.

import { handInWorkLanguage as t } from "../../data/languages/demo/hand-in-work";
import type { Assignment, StudentOnAssignment } from "../../interfaces";
import { newDemoId } from "../ids";
import { timestamp } from "../server/responses";
import type { DemoStore } from "../store";
import { sampleSubjectOf, seedSampleSubject, signInSample } from "./sampleSubject";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Homework 1 is out of this many points. */
export const HOMEWORK_MAX_SCORE = 10;

export function seedHandInWork(language: "en" | "th"): DemoStore {
  const store = seedSampleSubject("hand-in-work", language);
  const { subject, studentOnSubjects } = sampleSubjectOf(store);
  const now = timestamp();
  const today = Date.now();

  const homework: Assignment = {
    id: newDemoId(),
    createAt: now,
    updateAt: now,
    title: t.homeworkTitle(language),
    description: t.homeworkDescription(language),
    maxScore: HOMEWORK_MAX_SCORE,
    weight: null,
    beginDate: new Date(today - DAY_MS).toISOString(),
    dueDate: new Date(today + 3 * DAY_MS).toISOString(),
    subjectId: subject.id,
    order: 1,
    schoolId: subject.schoolId,
    status: "Published",
    type: "Assignment",
    preventFastForward: false,
    allowStudentViewScore: true,
    tags: [],
    quizSettings: null,
    rubricId: null,
  };

  // The server makes one row per student of the class when work is assigned.
  const work: StudentOnAssignment[] = studentOnSubjects.map((row) => ({
    id: newDemoId(),
    createAt: now,
    updateAt: now,
    title: row.title,
    firstName: row.firstName,
    lastName: row.lastName,
    photo: row.photo,
    blurHash: row.blurHash,
    number: row.number,
    score: null,
    body: "",
    isAssigned: true,
    status: "PENDDING",
    studentId: row.studentId,
    assignmentId: homework.id,
    studentOnSubjectId: row.id,
    schoolId: row.schoolId,
    subjectId: row.subjectId,
  }));

  store.assignments = [homework];
  store.studentOnAssignments = work;
  signInSample(store, 1);
  return store;
}
