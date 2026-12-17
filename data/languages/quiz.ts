import { Language } from "../../interfaces";

const t = (en: string, th: string) => (language: Language) =>
  language === "th" ? th : en;

export const quizLanguage = {
  questionCount: (l: Language, n: number) =>
    l === "th" ? `${n} ข้อ` : `${n} ${n === 1 ? "question" : "questions"}`,
  timeLimit: (l: Language, minutes: number) =>
    l === "th" ? `เวลา ${minutes} นาที` : `${minutes} minutes`,
  noTimeLimit: t("No time limit", "ไม่จำกัดเวลา"),
  dueAt: t("Due", "กำหนดส่ง"),
  testModeNotice: t(
    "Test mode is on. Your teacher will see if you leave this screen, switch apps, use a translator, or paste text.",
    "เปิดโหมดสอบอยู่ ครูจะเห็นหากคุณออกจากหน้านี้ สลับแอป ใช้ตัวแปลภาษา หรือวางข้อความ",
  ),
  start: t("Start quiz", "เริ่มทำแบบทดสอบ"),
  emptyQuiz: t("This quiz has no questions yet.", "แบบทดสอบนี้ยังไม่มีคำถาม"),
  questionOf: (l: Language, i: number, n: number) =>
    l === "th" ? `ข้อ ${i} จาก ${n}` : `Question ${i} of ${n}`,
  typeSingle: t("Choose one answer", "เลือกคำตอบเดียว"),
  typeMultiple: t("Choose all that apply", "เลือกได้หลายคำตอบ"),
  typeFillBlank: t("Fill in the blank", "เติมคำในช่องว่าง"),
  points: (l: Language, n: number) =>
    l === "th" ? `${n} คะแนน` : `${n} ${n === 1 ? "point" : "points"}`,
  previous: t("Previous", "ก่อนหน้า"),
  next: t("Next", "ถัดไป"),
  review: t("Review & submit", "ตรวจทานและส่ง"),
  saving: t("Saving…", "กำลังบันทึก…"),
  saved: t("Saved", "บันทึกแล้ว"),
  notSaved: t("Not saved, retrying", "ยังไม่ได้บันทึก กำลังลองใหม่"),
  timeLeft: t("Time left", "เวลาที่เหลือ"),
  unansweredTitle: t("Unanswered questions", "ข้อที่ยังไม่ได้ตอบ"),
  allAnswered: t("You answered every question.", "คุณตอบครบทุกข้อแล้ว"),
  goToQuestion: (l: Language, n: number) =>
    l === "th" ? `ไปข้อ ${n}` : `Go to question ${n}`,
  submit: t("Submit", "ส่งคำตอบ"),
  submitConfirm: t(
    "Submit your answers? You can't change them afterwards.",
    "ส่งคำตอบหรือไม่? ส่งแล้วจะแก้ไขไม่ได้",
  ),
  submitAnyway: t(
    "Some answers didn't save. Submit anyway?",
    "บางคำตอบยังไม่ได้บันทึก ส่งเลยหรือไม่?",
  ),
  cancel: t("Cancel", "ยกเลิก"),
  timeUp: t("Time's up. Submitting your answers…", "หมดเวลา กำลังส่งคำตอบ…"),
  awayTitle: t("You left the quiz", "คุณออกจากหน้าแบบทดสอบ"),
  awayBody: (l: Language, seconds: number) =>
    l === "th"
      ? `คุณออกไป ${seconds} วินาที ครูจะเห็นข้อมูลนี้`
      : `You were away for ${seconds}s. Your teacher can see this.`,
  backToQuiz: t("Back to the quiz", "กลับไปทำแบบทดสอบ"),
  submittedTitle: t("Submitted", "ส่งแล้ว"),
  yourScore: t("Your score", "คะแนนของคุณ"),
  scoreHidden: t(
    "Your teacher will share the score later.",
    "ครูจะแจ้งคะแนนภายหลัง",
  ),
  yourAnswer: t("Your answer", "คำตอบของคุณ"),
  correctAnswer: t("Correct answer", "คำตอบที่ถูก"),
  noAnswer: t("No answer", "ไม่ได้ตอบ"),
  backToClass: t("Back to class", "กลับไปที่ห้องเรียน"),
  questionsNav: t("Questions", "ข้อสอบ"),
  notFound: t("This quiz isn't available.", "ไม่พบแบบทดสอบนี้"),
  loadFailed: t("Couldn't load the quiz.", "โหลดแบบทดสอบไม่สำเร็จ"),
  retry: t("Try again", "ลองอีกครั้ง"),
  resetByTeacher: t(
    "Your teacher reset this quiz. You can start again.",
    "ครูรีเซ็ตแบบทดสอบนี้แล้ว คุณเริ่มทำใหม่ได้",
  ),
  // Self-study
  practiceGoal: (l: Language, percent: number) =>
    l === "th" ? `ทำให้ได้ ${percent}% จึงส่งได้` : `Get ${percent}% to hand in`,
  practiceGoalHint: t(
    "Try as many times as you like. Your best score is kept.",
    "ทำกี่ครั้งก็ได้ ระบบเก็บคะแนนที่ดีที่สุดไว้ให้",
  ),
  tryNumber: (l: Language, n: number) =>
    l === "th" ? `ครั้งที่ ${n}` : `Try ${n}`,
  checkAnswers: t("Check my answers", "ตรวจคำตอบ"),
  reviewAndCheck: t("Review & check", "ตรวจทานและตรวจคำตอบ"),
  checkAnyway: t(
    "Some answers didn't save. Check anyway?",
    "บางคำตอบยังไม่ได้บันทึก ตรวจเลยหรือไม่?",
  ),
  practicePassed: t("You passed!", "ผ่านแล้ว!"),
  practiceNotYet: t("Not yet, keep going", "ยังไม่ผ่าน สู้ต่อนะ"),
  toPass: (l: Language, percent: number) =>
    l === "th" ? `เกณฑ์ผ่าน ${percent}%` : `${percent}% to pass`,
  rightCount: (l: Language, right: number, total: number) =>
    l === "th" ? `ถูก ${right} จาก ${total} ข้อ` : `${right} of ${total} right`,
  tryAndBest: (l: Language, tries: number, best: number) =>
    l === "th"
      ? `ครั้งที่ ${tries} · คะแนนดีที่สุด ${best}%`
      : `Try ${tries} · best score ${best}%`,
  lookAgain: t("Look at these again", "ทบทวนข้อเหล่านี้อีกครั้ง"),
  allRight: t("Every answer is right", "ตอบถูกทุกข้อ"),
  right: t("Right", "ถูก"),
  notRight: t("Wrong", "ผิด"),
  handInBest: (l: Language, percent: number) =>
    l === "th" ? `ส่งงาน (${percent}%)` : `Hand in ${percent}%`,
  handInConfirm: (l: Language, percent: number) =>
    l === "th"
      ? `ส่งคะแนนที่ดีที่สุด ${percent}% หรือไม่? ส่งแล้วจะฝึกต่อไม่ได้`
      : `Hand in your best score, ${percent}%? You can't practise after that.`,
  handIn: t("Hand in", "ส่งงาน"),
  tryForMore: t("Try again for a better score", "ลองอีกครั้งเพื่อคะแนนที่ดีขึ้น"),
  questionImageAlt: t("Question image", "รูปภาพประกอบคำถาม"),
  kindLabel: (l: Language, kind: "IMAGE" | "PDF" | "VIDEO" | "AUDIO") =>
    ({
      IMAGE: l === "th" ? "รูปภาพ" : "Image",
      PDF: "PDF",
      VIDEO: l === "th" ? "วิดีโอ" : "Video",
      AUDIO: l === "th" ? "เสียง" : "Audio",
    })[kind],
  openPdf: t("Open", "เปิด"),
  closePdf: t("Close", "ปิด"),
  pdfPage: (l: Language, n: number, total: number) =>
    l === "th" ? `หน้า ${n} จาก ${total}` : `Page ${n} of ${total}`,
  zoomIn: t("Zoom in", "ขยาย"),
  zoomOut: t("Zoom out", "ย่อ"),
  pdfLoadError: t("Couldn't open this PDF", "เปิดไฟล์ PDF นี้ไม่ได้"),
  mediaLoadError: t("Couldn't load this file", "โหลดไฟล์นี้ไม่ได้"),
};
