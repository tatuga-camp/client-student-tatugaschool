// Seed for topic "what-students-see": the shared sample subject (10 students,
// no passwords, nobody signed in) plus what a student finds once inside:
//
// - 3 assignments, each in a different state for every student: graded
//   (REVIEWD, with a score, the student's answer and a teacher comment),
//   handed in and waiting (SUBMITTED), and still to do (PENDDING, due soon);
// - 2 announcements from the teacher, with a few reactions and one comment;
// - 8 past classes of attendance, mostly present, some late, sick or absent;
// - a few points from the subject's point items;
// - a "new announcement" notification for every student.
//
// Whichever name the visitor picks, they see all of it. Everything is written
// in the visitor's language; dates are relative to the moment of seeding.

import type {
  Announcement,
  Assignment,
  Attendance,
  AttendanceRow,
  CommentOnAnnouncement,
  CommentOnAssignment,
  FileOnStudentOnAssignment,
  Language,
  ReactionOnAnnouncement,
  ScoreOnStudent,
  StudentNotification,
  StudentOnAssignment,
} from "../../interfaces";
import { newDemoId } from "../ids";
import type { DemoStore } from "../store";
import { sampleSubjectOf, seedSampleSubject } from "./sampleSubject";

const DAY = 24 * 60 * 60 * 1000;

type AssignmentText = { title: string; description: string; answer: string };

const TEXT = {
  en: {
    graded: {
      title: "Parts of a plant cell",
      description:
        "<p>Draw a plant cell and label the cell wall, membrane, nucleus, chloroplasts and vacuole.</p>",
      answer:
        "<p>My plant cell: the cell wall keeps its shape, chloroplasts make food from sunlight, and the big vacuole stores water.</p>",
    },
    submitted: {
      title: "The water cycle",
      description:
        "<p>Explain evaporation, condensation and precipitation in your own words, with one example from home.</p>",
      answer:
        "<p>When I boil water the steam rises (evaporation), turns into drops on the lid (condensation) and falls back (precipitation).</p>",
    },
    todo: {
      title: "Weather journal",
      description:
        "<p>Write down the weather every morning for five days: sky, temperature and wind. Hand it in on Friday.</p>",
      answer: "",
    },
    teacherComment: "Great labels! Next time add the cytoplasm too.",
    announcements: [
      {
        title: "Science fair on Friday",
        content:
          "<p>Bring your weather journal on Friday. We will share our results in groups, so be ready to talk for one minute.</p>",
      },
      {
        title: "Welcome to Science!",
        content:
          "<p>Hello everyone! Your work, scores and attendance for this subject are all here. Check Classwork for what is due.</p>",
      },
    ],
    studentComment: "Can we work in pairs?",
  },
  th: {
    graded: {
      title: "ส่วนประกอบของเซลล์พืช",
      description:
        "<p>วาดภาพเซลล์พืช แล้วระบุผนังเซลล์ เยื่อหุ้มเซลล์ นิวเคลียส คลอโรพลาสต์ และแวคิวโอล</p>",
      answer:
        "<p>เซลล์พืชของฉัน: ผนังเซลล์ช่วยคงรูปร่าง คลอโรพลาสต์สร้างอาหารจากแสงแดด และแวคิวโอลขนาดใหญ่เก็บน้ำ</p>",
    },
    submitted: {
      title: "วัฏจักรของน้ำ",
      description:
        "<p>อธิบายการระเหย การควบแน่น และหยาดน้ำฟ้า ด้วยคำพูดของตัวเอง พร้อมยกตัวอย่างจากที่บ้านหนึ่งอย่าง</p>",
      answer:
        "<p>ตอนต้มน้ำ ไอน้ำลอยขึ้น (การระเหย) กลายเป็นหยดน้ำที่ฝาหม้อ (การควบแน่น) แล้วหยดกลับลงมา (หยาดน้ำฟ้า)</p>",
    },
    todo: {
      title: "บันทึกสภาพอากาศ",
      description:
        "<p>จดสภาพอากาศทุกเช้าเป็นเวลา 5 วัน ทั้งท้องฟ้า อุณหภูมิ และลม แล้วส่งในวันศุกร์</p>",
      answer: "",
    },
    teacherComment: "ระบุส่วนต่าง ๆ ได้ดีมาก ครั้งหน้าเพิ่มไซโทพลาซึมด้วยนะ",
    announcements: [
      {
        title: "งานวิทยาศาสตร์วันศุกร์นี้",
        content:
          "<p>วันศุกร์นี้ให้นำบันทึกสภาพอากาศมาด้วย เราจะแบ่งกลุ่มเล่าผลที่ได้ เตรียมพูดคนละหนึ่งนาที</p>",
      },
      {
        title: "ยินดีต้อนรับสู่วิชาวิทยาศาสตร์",
        content:
          "<p>สวัสดีทุกคน งาน คะแนน และการเข้าเรียนของวิชานี้อยู่ที่นี่ทั้งหมด ดูงานที่ต้องส่งได้ในหน้างานในชั้น</p>",
      },
    ],
    studentComment: "ทำเป็นคู่ได้ไหมครับ",
  },
} satisfies Record<
  Language,
  {
    graded: AssignmentText;
    submitted: AssignmentText;
    todo: AssignmentText;
    teacherComment: string;
    announcements: { title: string; content: string }[];
    studentComment: string;
  }
>;

/** Scores of the graded assignment (out of 40), by student number. */
const GRADED_SCORES = [36, 32, 38, 29, 34, 40, 31, 35, 27, 37];

/** Point items given to each student, by item index (sampleSubject's 5 items, the last is -1). */
const POINTS: number[][] = [
  [0, 1, 3],
  [0, 2],
  [0, 1, 2, 3],
  [1, 4],
  [0, 3],
  [0, 1, 2],
  [2],
  [0, 1],
  [3, 4],
  [0, 2, 3],
];

/**
 * Attendance status index (sampleSubject's list: 0 present, 1 late, 2 sick,
 * 3 absent) of student `i` (0-9) in class `j` (0-7, newest first): mostly
 * present, with a few of each other status spread over the class.
 */
export function sampleStatusIndex(i: number, j: number): number {
  if ((i + j) % 11 === 3) return 1;
  if (i === 3 && j === 5) return 2;
  if (i === 8 && j === 2) return 3;
  if ((i * 3 + j) % 17 === 7) return 1;
  return 0;
}

const ATTENDANCE_CLASSES = 8;

/** The last `count` weekdays before `now`, newest first, each at 09:00 local time. */
function pastWeekdays(now: Date, count: number): Date[] {
  const days: Date[] = [];
  const day = new Date(now);
  day.setHours(9, 0, 0, 0);
  while (days.length < count) {
    day.setDate(day.getDate() - 1);
    const weekday = day.getDay();
    if (weekday !== 0 && weekday !== 6) days.push(new Date(day));
  }
  return days;
}

// The API sends dates as ISO strings even though the interfaces say Date.
const iso = (date: Date) => date.toISOString();
const isoAsDate = (date: Date) => date.toISOString() as unknown as Date;

export function seedWhatStudentsSee(language: "en" | "th"): DemoStore {
  const store = seedSampleSubject("what-students-see", language);
  const text = TEXT[language];
  const sample = sampleSubjectOf(store);
  const { subject, teacher } = sample;
  const owner = { subjectId: subject.id, schoolId: subject.schoolId };
  const now = new Date();
  const at = (days: number, hour = 9) => {
    const date = new Date(now.getTime() + days * DAY);
    date.setHours(hour, 0, 0, 0);
    return date;
  };
  const teacherName = {
    firstName: teacher?.firstName ?? "",
    lastName: teacher?.lastName ?? "",
  };

  // ---- Assignments ---------------------------------------------------------
  const assignment = (
    words: AssignmentText,
    order: number,
    maxScore: number,
    begin: Date,
    due: Date,
  ): Assignment => ({
    id: newDemoId(),
    createAt: isoAsDate(begin),
    updateAt: isoAsDate(begin),
    title: words.title,
    description: words.description,
    maxScore,
    weight: null,
    beginDate: iso(begin),
    dueDate: iso(due),
    order,
    status: "Published",
    type: "Assignment",
    allowStudentViewScore: true,
    tags: [],
    ...owner,
  });
  const graded = assignment(text.graded, 1, 40, at(-16, 8), at(-9, 23));
  const submitted = assignment(text.submitted, 2, 30, at(-7, 8), at(-2, 23));
  const todo = assignment(text.todo, 3, 30, at(-1, 8), at(3, 23));
  store.assignments = [graded, submitted, todo];

  const works: StudentOnAssignment[] = [];
  const answers: FileOnStudentOnAssignment[] = [];
  const comments: CommentOnAssignment[] = [];
  sample.studentOnSubjects.forEach((row, index) => {
    const work = (
      target: Assignment,
      status: StudentOnAssignment["status"],
      extra: Partial<StudentOnAssignment>,
    ): StudentOnAssignment => ({
      id: newDemoId(),
      createAt: target.createAt,
      updateAt: target.createAt,
      title: row.title,
      firstName: row.firstName,
      lastName: row.lastName,
      photo: row.photo,
      blurHash: row.blurHash,
      number: row.number,
      score: null,
      body: "",
      isAssigned: true,
      status,
      studentId: row.studentId,
      assignmentId: target.id,
      studentOnSubjectId: row.id,
      ...owner,
      ...extra,
    });
    const gradedWork = work(graded, "REVIEWD", {
      score: GRADED_SCORES[index] ?? 30,
      completedAt: iso(at(-10, 19)),
      reviewdAt: iso(at(-8, 15)),
      updateAt: isoAsDate(at(-8, 15)),
    });
    const submittedWork = work(submitted, "SUBMITTED", {
      completedAt: iso(at(-3, 20)),
      updateAt: isoAsDate(at(-3, 20)),
    });
    works.push(gradedWork, submittedWork, work(todo, "PENDDING", {}));

    for (const [done, words, when] of [
      [gradedWork, text.graded, at(-10, 19)],
      [submittedWork, text.submitted, at(-3, 20)],
    ] as const) {
      answers.push({
        id: newDemoId(),
        createAt: isoAsDate(when),
        updateAt: isoAsDate(when),
        type: "tiny-editor",
        body: words.answer,
        contentType: "TEXT",
        name: language === "th" ? "โน้ต 1" : "Note 1",
        size: 0,
        studentOnAssignmentId: done.id,
        ...owner,
      });
    }

    if (teacher) {
      const when = iso(at(-8, 15));
      comments.push({
        id: newDemoId(),
        createAt: when,
        updateAt: when,
        content: text.teacherComment,
        title: "",
        firstName: teacher.firstName,
        lastName: teacher.lastName,
        photo: teacher.photo,
        status: teacher.status,
        role: teacher.role,
        email: teacher.email,
        studentOnAssignmentId: gradedWork.id,
        teacherOnSubjectId: teacher.id,
        userId: teacher.userId,
        ...owner,
      });
    }
  });
  store.studentOnAssignments = works;
  store.fileOnStudentOnAssignments = answers;
  store.commentOnAssignments = comments;

  // ---- Announcements -------------------------------------------------------
  const announcements: Announcement[] = text.announcements.map(
    (words, index) => {
      const when = iso(at(index === 0 ? -1 : -15, 7));
      return {
        id: newDemoId(),
        createAt: when,
        updateAt: when,
        title: words.title,
        content: words.content,
        ...teacherName,
        photo: teacher?.photo,
        blurHash: teacher?.blurHash,
        userId: teacher?.userId ?? subject.userId,
        ...owner,
        files: [],
        reactions: [],
        _count: { comments: 0 },
      };
    },
  );
  const react = (
    announcement: Announcement,
    number: number,
    emoji: string,
  ): ReactionOnAnnouncement => {
    const row = sample.studentOnSubjects[number - 1];
    return {
      id: newDemoId(),
      createAt: announcement.createAt,
      updateAt: announcement.createAt,
      emoji,
      firstName: row.firstName,
      photo: row.photo,
      announcementId: announcement.id,
      studentId: row.studentId,
      ...owner,
    };
  };
  const [newest, older] = announcements;
  newest.reactions = [
    react(newest, 2, "👍"),
    react(newest, 3, "🎉"),
    react(newest, 5, "👍"),
  ];
  older.reactions = [
    react(older, 2, "❤️"),
    react(older, 4, "👍"),
    react(older, 6, "❤️"),
    react(older, 9, "🎉"),
  ];
  const commenter = sample.studentOnSubjects[1];
  const commentAt = iso(at(-1, 18));
  const announcementComments: CommentOnAnnouncement[] = [
    {
      id: newDemoId(),
      createAt: commentAt,
      updateAt: commentAt,
      content: text.studentComment,
      title: commenter.title,
      firstName: commenter.firstName,
      lastName: commenter.lastName,
      photo: commenter.photo,
      blurHash: commenter.blurHash,
      number: commenter.number,
      announcementId: newest.id,
      studentId: commenter.studentId,
      ...owner,
    },
  ];
  newest._count = { comments: announcementComments.length };
  store.announcements = announcements;
  store.commentOnAnnouncements = announcementComments;

  store.notifications = sample.students.map(
    (student): StudentNotification => ({
      id: newDemoId(),
      createAt: newest.createAt,
      studentId: student.id,
      actorName: `${teacherName.firstName} ${teacherName.lastName}`.trim(),
      actorId: newest.userId,
      actorImage: teacher?.photo ?? "",
      type: "NEW_ANNOUNCEMENT",
      message: newest.title,
      link: `/subject/${subject.id}?tab=classwork&announcement_id=${newest.id}`,
      isRead: false,
      ...owner,
    }),
  );

  // ---- Attendance history --------------------------------------------------
  const table = sample.attendanceTable;
  if (table) {
    const rows: AttendanceRow[] = pastWeekdays(now, ATTENDANCE_CLASSES).map(
      (start) => ({
        id: newDemoId(),
        createAt: isoAsDate(start),
        updateAt: isoAsDate(start),
        startDate: isoAsDate(start),
        endDate: isoAsDate(new Date(start.getTime() + 60 * 60 * 1000)),
        attendanceTableId: table.id,
        type: "NORMAL",
        ...owner,
      }),
    );
    const attendances: Attendance[] = [];
    sample.studentOnSubjects.forEach((row, i) => {
      rows.forEach((classRow, j) => {
        const status = table.statusLists[sampleStatusIndex(i, j)];
        attendances.push({
          id: newDemoId(),
          createAt: classRow.startDate,
          updateAt: classRow.startDate,
          startDate: classRow.startDate,
          endDate: classRow.endDate,
          status: status?.title ?? "",
          note: null,
          attendanceTableId: table.id,
          studentId: row.studentId,
          attendanceRowId: classRow.id,
          studentOnSubjectId: row.id,
          ...owner,
        });
      });
    });
    store.attendanceRows = rows;
    store.attendances = attendances;
  }

  // ---- Points --------------------------------------------------------------
  const items = store.scoreOnSubjects.filter(
    (item) => item.subjectId === subject.id,
  );
  const points: ScoreOnStudent[] = [];
  sample.studentOnSubjects.forEach((row, index) => {
    (POINTS[index] ?? []).forEach((itemIndex, k) => {
      const item = items[itemIndex];
      if (!item) return;
      const when = isoAsDate(at(-(2 + k * 4), 10));
      points.push({
        id: newDemoId(),
        createAt: when,
        updateAt: when,
        score: item.score,
        title: item.title,
        icon: item.icon,
        scoreOnSubjectId: item.id,
        studentId: row.studentId,
        studentOnSubjectId: row.id,
        ...owner,
      });
    });
  });
  store.scoreOnStudents = points;

  return store;
}
