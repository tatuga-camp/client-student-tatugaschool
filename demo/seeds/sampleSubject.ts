// The sample both student topics start from: one school, one class of 10
// students (none has a password), and one subject, "Science", with its
// teacher, its roster, the default attendance table, grade ranges and point
// items. Everything else is empty; each topic's seed adds its own records
// (assignments, announcements, attendance history, scores).
//
// The subject's class code is DEMO_CLASS_CODE, which the pick-your-name page
// (pages/index.tsx) knows as the demo's.

import { defaultBlurHash } from "../../data/defaultBlurHash";
import type {
  AttendanceStatusList,
  Grade,
  GradeRule,
  Language,
  ScoreOnSubject,
  Student,
  StudentOnSubject,
  Subject,
  TeacherOnSubject,
} from "../../interfaces";
import { newDemoId } from "../ids";
import { DEMO_CLASS_CODE } from "../mode";
import type { DemoTopicId } from "../mode";
import { timestamp } from "../server/responses";
import {
  DEMO_STORE_VERSION,
  DemoAttendanceTable,
  DemoStore,
  emptyDemoLists,
} from "../store";

const AVATAR = "https://storage.tatugaschool.com/AVATAR";

// The same default pictures the server hands a student created without a photo.
const avatar = (n: number) => `${AVATAR}/${n}.png`;

const TEXT = {
  en: {
    subjectTitle: "Science",
    subjectDescription: "A sample subject for trying Tatuga School.",
    teacherFirstName: "Demo",
    teacherLastName: "Teacher",
    attendanceTitle: "Default",
    attendanceDescription: "Attendance table for Science",
    statuses: ["Present", "Late", "Sick", "Absent", "Holiday"],
  },
  th: {
    subjectTitle: "วิทยาศาสตร์",
    subjectDescription: "วิชาตัวอย่างสำหรับทดลองใช้ Tatuga School",
    teacherFirstName: "ครู",
    teacherLastName: "สาธิต",
    attendanceTitle: "ตารางเข้าเรียน",
    attendanceDescription: "ตารางเข้าเรียนวิชา วิทยาศาสตร์",
    statuses: ["มาเรียน", "มาสาย", "ลาป่วย", "ขาดเรียน", "วันหยุด"],
  },
} satisfies Record<Language, Record<string, string | string[]>>;

type SampleName = { title: string; firstName: string; lastName: string };

// The same ten the teacher app's demo uses.
const SAMPLE_NAMES: Record<Language, SampleName[]> = {
  en: [
    { title: "Mr.", firstName: "Liam", lastName: "Carter" },
    { title: "Ms.", firstName: "Olivia", lastName: "Bennett" },
    { title: "Mr.", firstName: "Noah", lastName: "Hughes" },
    { title: "Ms.", firstName: "Emma", lastName: "Foster" },
    { title: "Mr.", firstName: "Ethan", lastName: "Brooks" },
    { title: "Ms.", firstName: "Ava", lastName: "Morgan" },
    { title: "Mr.", firstName: "Lucas", lastName: "Reed" },
    { title: "Ms.", firstName: "Mia", lastName: "Parker" },
    { title: "Mr.", firstName: "Mason", lastName: "Hayes" },
    { title: "Ms.", firstName: "Sophia", lastName: "Turner" },
  ],
  th: [
    { title: "ด.ช.", firstName: "กิตติพงศ์", lastName: "ใจดี" },
    { title: "ด.ญ.", firstName: "กมลชนก", lastName: "รักเรียน" },
    { title: "ด.ช.", firstName: "ธนกฤต", lastName: "สุขสวัสดิ์" },
    { title: "ด.ญ.", firstName: "ณัฐธิดา", lastName: "แสงทอง" },
    { title: "ด.ช.", firstName: "ปัณณวัฒน์", lastName: "ศรีสุข" },
    { title: "ด.ญ.", firstName: "พิมพ์ชนก", lastName: "บุญมา" },
    { title: "ด.ช.", firstName: "ภูมิพัฒน์", lastName: "ทองดี" },
    { title: "ด.ญ.", firstName: "วรินทร", lastName: "มีสุข" },
    { title: "ด.ช.", firstName: "ศุภกร", lastName: "พรหมมา" },
    { title: "ด.ญ.", firstName: "อริสา", lastName: "วงศ์ใหญ่" },
  ],
};

// The server's defaults for a new subject (src/subject/subject.service.ts
// createSubject and src/attendance-table/attendance-table.service.ts).
const GRADE_RULES: GradeRule[] = [
  { min: 80, max: 100, grade: "4" },
  { min: 75, max: 79, grade: "3.5" },
  { min: 70, max: 74, grade: "3" },
  { min: 65, max: 69, grade: "2.5" },
  { min: 60, max: 64, grade: "2" },
  { min: 55, max: 59, grade: "1.5" },
  { min: 50, max: 54, grade: "1" },
  { min: 0, max: 49, grade: "0" },
];

const STATUS_VALUES = [
  { value: 1, color: "#22c55e" },
  { value: 1, color: "#eab308" },
  { value: 1, color: "#f97316" },
  { value: -1, color: "#ef4444" },
  { value: 1, color: "#0ea5e9" },
];

const SCORE_ITEMS = [
  { title: "Good Job", icon: `${AVATAR}/Good-job.webp`, score: 1 },
  { title: "Well Done", icon: `${AVATAR}/Well-Done.webp`, score: 1 },
  { title: "Keep It Up", icon: `${AVATAR}/Keep-It-Up.webp`, score: 1 },
  { title: "Excellent", icon: `${AVATAR}/Excellent.webp`, score: 1 },
  {
    title: "Needs Improvement",
    icon: `${AVATAR}/Needs-Improvement.webp`,
    score: -1,
  },
];

/** The year a new subject gets by default: "1/<this year>". */
export function defaultEducationYear(date: Date = new Date()): string {
  return `1/${date.getFullYear()}`;
}

/**
 * A store for `topic` holding the sample class and subject. Nobody is signed
 * in; a topic that starts inside the subject calls signInSample on it.
 */
export function seedSampleSubject(
  topic: DemoTopicId,
  language: "en" | "th",
): DemoStore {
  const text = TEXT[language];
  const now = timestamp();
  const schoolId = newDemoId();
  const classId = newDemoId();
  const teacherUserId = newDemoId();
  const subjectId = newDemoId();
  const owner = { subjectId, schoolId };

  const subject: Subject = {
    id: subjectId,
    createAt: now,
    updateAt: now,
    title: text.subjectTitle,
    educationYear: defaultEducationYear(),
    description: text.subjectDescription,
    order: 1,
    classId,
    userId: teacherUserId,
    schoolId,
    code: DEMO_CLASS_CODE,
    wheelOfNamePath: null,
    allowStudentDeleteWork: true,
    allowStudentViewOverallScore: true,
    allowStudentViewGrade: true,
    allowStudentViewAttendance: true,
    allowStudentViewScoreOnAssignment: true,
    allowStudentDoneAssignmentInOrder: false,
    allowHideStudentList: false,
    isLocked: false,
    isAchieved: false,
  };

  const teacher: TeacherOnSubject = {
    id: newDemoId(),
    createAt: now,
    updateAt: now,
    status: "ACCEPT",
    role: "ADMIN",
    firstName: text.teacherFirstName,
    lastName: text.teacherLastName,
    // Not a real mailbox, and nothing is ever sent to it.
    email: "demo-teacher@example.com",
    blurHash: defaultBlurHash,
    photo: avatar(16),
    phone: "",
    userId: teacherUserId,
    ...owner,
  };

  const students: Student[] = SAMPLE_NAMES[language].map((name, index) => ({
    id: newDemoId(),
    createAt: now,
    updateAt: now,
    title: name.title,
    firstName: name.firstName,
    lastName: name.lastName,
    photo: avatar(index + 1),
    blurHash: defaultBlurHash,
    number: String(index + 1),
    schoolId,
    classId,
  }));

  const studentOnSubjects: StudentOnSubject[] = students.map(
    (student, index) => ({
      id: newDemoId(),
      createAt: now,
      updateAt: now,
      title: student.title,
      firstName: student.firstName,
      lastName: student.lastName,
      photo: student.photo,
      blurHash: defaultBlurHash,
      number: student.number,
      totalSpeicalScore: 0,
      studentId: student.id,
      classId,
      order: index + 1,
      isActive: true,
      ...owner,
    }),
  );

  const grade: Grade = {
    id: newDemoId(),
    createAt: now,
    updateAt: now,
    gradeRules: GRADE_RULES.map((rule) => ({ ...rule })),
    ...owner,
  };

  const scoreOnSubjects: ScoreOnSubject[] = SCORE_ITEMS.map((item) => ({
    id: newDemoId(),
    createAt: now,
    updateAt: now,
    ...item,
    isDeleted: false,
    blurHash: defaultBlurHash,
    weight: null,
    maxScore: null,
    ...owner,
  }));

  const tableId = newDemoId();
  const statusLists: AttendanceStatusList[] = STATUS_VALUES.map(
    (status, index) => ({
      id: newDemoId(),
      createAt: now,
      updateAt: now,
      title: text.statuses[index],
      ...status,
      isHidden: false,
      attendanceTableId: tableId,
      ...owner,
    }),
  );
  const attendanceTable: DemoAttendanceTable = {
    id: tableId,
    createAt: now,
    updateAt: now,
    title: text.attendanceTitle,
    description: text.attendanceDescription,
    ...owner,
    statusLists,
  };

  return {
    version: DEMO_STORE_VERSION,
    topic,
    language,
    signedInStudentId: null,
    schoolId,
    ...emptyDemoLists(),
    students,
    subjects: [subject],
    studentOnSubjects,
    teacherOnSubjects: [teacher],
    scoreOnSubjects,
    attendanceTables: [attendanceTable],
    grades: [grade],
  };
}

export type SampleSubject = {
  subject: Subject;
  teacher: TeacherOnSubject | undefined;
  /** The class's students, by number. */
  students: Student[];
  /** The subject's roster, by number. */
  studentOnSubjects: StudentOnSubject[];
  attendanceTable: DemoAttendanceTable | undefined;
};

/**
 * The sample subject of a store made by seedSampleSubject (its first one).
 * Throws when the store has no subject: call it on a seed.
 */
export function sampleSubjectOf(store: DemoStore): SampleSubject {
  const subject = store.subjects[0];
  if (!subject) {
    throw new Error("sampleSubjectOf: the store has no sample subject");
  }
  const byNumber = (a: { number: string }, b: { number: string }) =>
    Number(a.number) - Number(b.number);
  return {
    subject,
    teacher: store.teacherOnSubjects.find(
      (row) => row.subjectId === subject.id,
    ),
    students: store.students
      .filter((student) => student.classId === subject.classId)
      .sort(byNumber),
    studentOnSubjects: store.studentOnSubjects
      .filter((row) => row.subjectId === subject.id)
      .sort(byNumber),
    attendanceTable: store.attendanceTables.find(
      (table) => table.subjectId === subject.id,
    ),
  };
}

/** Signs in the sample's student number `number` (1 to 10). Changes `store`. */
export function signInSample(store: DemoStore, number = 1): Student {
  const student = sampleSubjectOf(store).students[number - 1];
  if (!student) throw new Error(`signInSample: no student number ${number}`);
  store.signedInStudentId = student.id;
  return student;
}

/** The student signed in in the demo, or null. */
export function signedInStudent(store: DemoStore): Student | null {
  return (
    store.students.find((student) => student.id === store.signedInStudentId) ??
    null
  );
}

/** The signed-in student's row in the sample subject's roster, or null. */
export function signedInStudentOnSubject(
  store: DemoStore,
  subjectId: string = store.subjects[0]?.id ?? "",
): StudentOnSubject | null {
  return (
    store.studentOnSubjects.find(
      (row) =>
        row.subjectId === subjectId &&
        row.studentId === store.signedInStudentId,
    ) ?? null
  );
}

/** The welcome page, where a class code is typed. */
export const WELCOME_URL = "/welcome";

/** The pick-your-name page of the sample subject. */
export function pickNameUrl(): string {
  return `/?subject_code=${DEMO_CLASS_CODE}`;
}

/**
 * The sample subject's page (`tab`: classwork, progress, subjects or me;
 * none is Home), or the welcome page when the store has no subject.
 */
export function sampleSubjectUrl(
  store: DemoStore,
  tab?: "classwork" | "progress" | "subjects" | "me",
): string {
  const subject = store.subjects[0];
  if (!subject) return WELCOME_URL;
  return `/subject/${subject.id}${tab ? `?tab=${tab}` : ""}`;
}

/** The page of one assignment of the sample subject. */
export function sampleAssignmentUrl(
  store: DemoStore,
  assignmentId: string,
): string {
  const subject = store.subjects[0];
  if (!subject) return WELCOME_URL;
  return `/subject/${subject.id}/assignment/${assignmentId}`;
}
