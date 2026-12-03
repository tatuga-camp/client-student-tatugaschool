import { Language } from "../../../interfaces";

// Strings of the "what-students-see" demo topic
// (demo/topics/what-students-see.ts). Screen names follow the student app:
// welcome button "Join" / "เข้าร่วม", tabs "Classwork" / "งานในชั้น",
// "Progress" / "ผลการเรียน", "Me" / "ฉัน", Classwork switch "Announcements" /
// "ประกาศ", Progress switch "Grades" / "คะแนน" and "Attendance" / "เข้าเรียน".
// The class code is DEMO_CLASS_CODE, shown in capitals as the boxes show it.
export const whatStudentsSeeLanguage = {
  topicTitle: (language: Language) =>
    language === "th" ? "นักเรียนเห็นอะไรบ้าง" : "What students see",
  finishTitle: (language: Language) =>
    language === "th"
      ? "คุณได้เห็นมุมมองของนักเรียนแล้ว"
      : "You have seen the student's side",
  finishBody: (language: Language) =>
    language === "th"
      ? "สมัครบัญชีครูฟรี แล้วให้นักเรียนของคุณเข้าห้องเรียนด้วยรหัสแบบนี้"
      : "Sign up for a free teacher account and let your students join with a code like this one.",

  stepJoinTitle: (language: Language) =>
    language === "th" ? "ใส่รหัสห้องเรียน TATUGA" : "Enter the class code TATUGA",
  stepJoinBody: (language: Language) =>
    language === "th"
      ? "นักเรียนไม่ต้องสมัครสมาชิก แค่พิมพ์รหัสห้องเรียนที่ครูให้ ลองพิมพ์ TATUGA ในช่อง แล้วกด \"เข้าร่วม\""
      : "Students don't make an account. They type the class code their teacher gives them. Type TATUGA in the boxes and press Join.",

  stepPickNameTitle: (language: Language) =>
    language === "th" ? "เลือกชื่อของคุณ" : "Pick a name",
  stepPickNameBody: (language: Language) =>
    language === "th"
      ? "แตะชื่อนักเรียนคนไหนก็ได้ นักเรียนตัวอย่างไม่มีรหัสผ่าน ส่วนห้องเรียนจริง ครูตั้งรหัสผ่านให้นักเรียนแต่ละคนได้ ถ้ากลับมาที่หน้าใส่รหัส ให้พิมพ์ TATUGA อีกครั้ง"
      : "Tap any student. The sample students have no password; in a real class the teacher can give each student one. Back on the code page? Type TATUGA again.",

  stepClassworkTitle: (language: Language) =>
    language === "th" ? "เปิดงานในชั้น" : "Open Classwork",
  stepClassworkBody: (language: Language) =>
    language === "th"
      ? "แตะ \"งานในชั้น\" ที่แถบด้านล่าง นักเรียนจะเห็นงานทุกชิ้นของวิชา ทั้งงานที่ครูตรวจแล้ว งานที่ส่งแล้ว และงานที่ยังต้องทำ"
      : "Tap Classwork in the tab bar. Students see every piece of work in the subject: graded, handed in, and still to do.",

  stepProgressTitle: (language: Language) =>
    language === "th" ? "ดูผลการเรียน" : "Check Progress",
  stepProgressBody: (language: Language) =>
    language === "th"
      ? "แตะ \"ผลการเรียน\" เพื่อดูคะแนนงาน คะแนนพิเศษ และเกรด แล้วสลับไปที่ \"เข้าเรียน\" เพื่อดูประวัติการเข้าเรียนแต่ละคาบ"
      : "Tap Progress to see scores, points and the grade. Switch to Attendance for the class-by-class record.",

  stepMoreTitle: (language: Language) =>
    language === "th"
      ? "อ่านประกาศ หรือเปิดหน้าฉัน"
      : "Read an announcement or open Me",
  stepMoreBody: (language: Language) =>
    language === "th"
      ? "ใน \"งานในชั้น\" แตะ \"ประกาศ\" เพื่ออ่านข่าวจากครู กดอีโมจิหรือแสดงความคิดเห็นได้ หรือแตะ \"ฉัน\" เพื่อดูโปรไฟล์และสรุปการส่งงานของนักเรียน"
      : "In Classwork, tap Announcements to read news from the teacher, react or comment. Or tap Me for the student's profile and progress at a glance.",
};
