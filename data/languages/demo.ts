import { Language } from "../../interfaces";

// Strings of the demo guide itself (panel, phone bar, finish card, notices).
// Each topic's own title and steps are in data/languages/demo/<topic>.ts.
export const demoLanguageData = {
  unavailable: (language: Language) => {
    switch (language) {
      case "th":
        return "ใช้ในโหมดทดลองไม่ได้";
      default:
        return "Not available in the demo";
    }
  },
  unavailableBody: (language: Language) => {
    switch (language) {
      case "th":
        return "ส่วนนี้ใช้ได้กับห้องเรียนจริง ในโหมดทดลองจะไม่มีการส่งข้อมูลออกไปไหน";
      default:
        return "This works in a real class. Nothing in the demo is sent anywhere.";
    }
  },
  opening: (language: Language) => {
    switch (language) {
      case "th":
        return "กำลังเปิดโหมดทดลอง…";
      default:
        return "Opening the demo…";
    }
  },

  // Guide panel, phone bar and finish card.
  progress: (language: Language, done: number, total: number) =>
    language === "th" ? `${done} จาก ${total}` : `${done} of ${total}`,
  stepsHeading: (language: Language) =>
    language === "th" ? "ขั้นตอน" : "Steps",
  stepDone: (language: Language) => (language === "th" ? "เสร็จแล้ว" : "Done"),
  notice: (language: Language) =>
    language === "th"
      ? "โหมดสาธิต — ข้อมูลในหน้านี้ไม่ถูกบันทึกลงบัญชีจริง และเก็บไว้ในเบราว์เซอร์นี้เท่านั้น"
      : "Demo — nothing here is saved to a real account. It is kept in this browser only.",
  noticeNotKept: (language: Language) =>
    language === "th"
      ? "เบราว์เซอร์นี้ไม่สามารถเก็บความคืบหน้าได้"
      : "This browser can't keep your progress.",
  startOver: (language: Language) =>
    language === "th" ? "เริ่มใหม่" : "Start over",
  exit: (language: Language) => (language === "th" ? "ออก" : "Exit"),
  signUp: (language: Language) =>
    language === "th" ? "สมัครสมาชิก" : "Sign up",
  demoBadge: (language: Language) => (language === "th" ? "สาธิต" : "Demo"),
  showSteps: (language: Language) =>
    language === "th" ? "ดูขั้นตอนทั้งหมด" : "Show all steps",
  close: (language: Language) => (language === "th" ? "ปิด" : "Close"),
  allDone: (language: Language) =>
    language === "th" ? "ครบทุกขั้นตอนแล้ว" : "All steps done",
  backToHowTo: (language: Language) =>
    language === "th" ? "กลับไปหน้าวิธีใช้งาน" : "Back to how-to",
  keepExploring: (language: Language) =>
    language === "th" ? "สำรวจต่อ" : "Keep exploring",
  nextTopic: (language: Language, title: string) =>
    language === "th" ? `หัวข้อถัดไป: ${title}` : `Next: ${title}`,

  // The phone frame on a computer.
  studentView: (language: Language) =>
    language === "th" ? "มุมมองของนักเรียน" : "Student view",
  phoneCaption: (language: Language) =>
    language === "th"
      ? "นี่คือแอปที่นักเรียนใช้บนมือถือ ลองแตะในจอได้เลย"
      : "This is the app students use on their phones. Try it in the screen.",
  phoneTitle: (language: Language) =>
    language === "th" ? "แอปนักเรียน (โหมดสาธิต)" : "Student app (demo)",
};
