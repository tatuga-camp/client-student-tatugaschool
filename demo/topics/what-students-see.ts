// Topic "what-students-see": What students see.
//
// Starts on the welcome page, signed out. The visitor joins with the class
// code (DEMO_CLASS_CODE), picks a name (no password, no Turnstile in the
// demo), then looks around: Classwork, Progress, and an announcement or the
// Me tab. Opening a tab has no server data, so those steps are "seen" steps
// on elements of the real screens (names in docs/demo-topics.md):
//
// - `pick-student`: a name tile of the pick-your-name page (step 1; signing
//   in records it too, see demo/server/handlers/shell.ts)
// - `classwork-assignments`: Classwork's Assignments switch (step 3)
// - `progress-view`: the Progress tab's Grades / Attendance content (step 4)
// - `announcement-or-me`: on every announcement card and on the Me tab's
//   name block (step 5: "either has been seen", so both carry one name)
//
// Step 2 is a data step: the demo store has a signed-in student.

import { whatStudentsSeeLanguage as t } from "../../data/languages/demo/what-students-see";
import type { DemoRoute, DemoStep, DemoTopic } from "../guide";
import { queryValue } from "../guide";
import { WELCOME_URL } from "../seeds/sampleSubject";
import { PICK_STUDENT_GUIDE } from "../server/handlers/shell";
import type { DemoStore } from "../store";

export const SUBJECT_PATHNAME = "/subject/[subjectId]";

/** Guide names of the seen steps. */
export const SEEN = {
  pickName: PICK_STUDENT_GUIDE,
  classwork: "classwork-assignments",
  progress: "progress-view",
  more: "announcement-or-me",
} as const;

/** True when the demo store has a signed-in student that it knows. */
export function hasSignedIn(store: DemoStore): boolean {
  const id = store.signedInStudentId;
  return id !== null && store.students.some((student) => student.id === id);
}

/** Step 5's ring: Classwork's Announcements switch there, else the Me tab. */
export function moreTarget(route: DemoRoute): string[] {
  if (
    route.pathname === SUBJECT_PATHNAME &&
    queryValue(route, "tab") === "classwork"
  ) {
    return ["classwork-announcements", "tab-me"];
  }
  return ["tab-me"];
}

const steps: DemoStep[] = [
  {
    id: "join-with-code",
    kind: "seen",
    seen: SEEN.pickName,
    target: "join-form",
    title: t.stepJoinTitle,
    body: t.stepJoinBody,
  },
  {
    id: "pick-name",
    kind: "data",
    // The welcome page's form when the visitor is back there (browser Back,
    // or Log out in the Me tab).
    target: [SEEN.pickName, "join-form"],
    title: t.stepPickNameTitle,
    body: t.stepPickNameBody,
    isDone: (store) => hasSignedIn(store),
  },
  {
    id: "open-classwork",
    kind: "seen",
    seen: SEEN.classwork,
    target: "tab-classwork",
    title: t.stepClassworkTitle,
    body: t.stepClassworkBody,
  },
  {
    id: "open-progress",
    kind: "seen",
    seen: SEEN.progress,
    target: "tab-progress",
    title: t.stepProgressTitle,
    body: t.stepProgressBody,
  },
  {
    id: "announcement-or-me",
    kind: "seen",
    seen: SEEN.more,
    target: moreTarget,
    title: t.stepMoreTitle,
    body: t.stepMoreBody,
  },
];

export const whatStudentsSeeTopic: DemoTopic = {
  id: "what-students-see",
  title: t.topicTitle,
  steps,
  startUrl: () => WELCOME_URL,
  finishTitle: t.finishTitle,
  finishBody: t.finishBody,
};
