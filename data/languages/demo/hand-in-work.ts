import { Language } from "../../../interfaces";

// Strings of the "hand-in-work" demo topic (demo/topics/hand-in-work.ts), its
// seed (demo/seeds/hand-in-work.ts) and its fake-server routes
// (demo/server/handlers/topics/hand-in-work.ts).
export const handInWorkLanguage = {
  topicTitle: (language: Language) =>
    language === "th" ? "นักเรียนส่งงานอย่างไร" : "How students hand in work",
  finishTitle: (language: Language) =>
    language === "th"
      ? "คุณส่งงานแบบนักเรียนเสร็จแล้ว"
      : "You handed in work as a student",
  finishBody: (language: Language) =>
    language === "th"
      ? "นักเรียนเปิดงาน เขียนคำตอบ กดส่ง แล้วเห็นคะแนนกับความเห็นของครูบนมือถือ สมัครบัญชีครูฟรี แล้วสั่งงานให้นักเรียนของคุณส่งแบบนี้"
      : "Students open the work, write an answer, turn it in, then see your score and comment on their phone. Sign up for a free teacher account and set work for your students to hand in like this.",

  // Step 1
  stepOpenTitle: (language: Language) =>
    language === "th" ? "เปิดงาน การบ้าน 1" : "Open Homework 1",
  stepOpenBody: (language: Language) =>
    language === "th"
      ? "คุณเข้าสู่ระบบเป็นนักเรียนตัวอย่างแล้ว แตะ การบ้าน 1 เพื่อเปิดงานที่ครูสั่ง"
      : "You are signed in as a sample student. Tap Homework 1 to open the work your teacher set.",

  // Step 2
  stepAnswerTitle: (language: Language) =>
    language === "th" ? "เขียนคำตอบ" : "Write your answer",
  stepAnswerBody: (language: Language) =>
    language === "th"
      ? "แตะ เพิ่มงาน แล้วเลือก บันทึก พิมพ์คำตอบแล้วกด บันทึก (แนบลิงก์ก็ได้) การอัปโหลดไฟล์และรูปภาพใช้ไม่ได้ในโหมดทดลอง"
      : "Tap Add work, then Note. Type your answer and tap Save (a link counts too). Uploading photos and files is not available in the demo.",

  // Step 3
  stepTurnInTitle: (language: Language) =>
    language === "th" ? "ส่งงาน" : "Turn it in",
  stepTurnInBody: (language: Language) =>
    language === "th"
      ? "เมื่อพร้อมแล้ว แตะ ยืนยันการส่งงาน ครูจะเห็นทันทีว่าคุณส่งงานแล้ว"
      : "Tap Mark as done when you are ready. The teacher sees straight away that it is handed in.",

  // Step 4
  stepGradeTitle: (language: Language) =>
    language === "th" ? "ให้ครูตรวจงาน" : "Have the teacher grade it",
  stepGradeBody: (language: Language) =>
    language === "th"
      ? "ครูไม่ได้อยู่ในโหมดทดลองนี้ กดปุ่มด้านล่างแทนครู ครูจะให้คะแนนและเขียนความคิดเห็นหนึ่งข้อ จากนั้นแตะ กลับไปงานทั้งหมด"
      : "The teacher is not in this demo, so press the button below for them. They give a score and write one comment. Then tap Back to classwork.",
  gradeButton: (language: Language) =>
    language === "th" ? "ให้ครูตรวจงาน" : "Have the teacher grade it",

  // Step 5
  stepSeeTitle: (language: Language) =>
    language === "th" ? "ดูคะแนนและความเห็นของครู" : "See the score and comment",
  stepSeeBody: (language: Language) =>
    language === "th"
      ? "เปิด การบ้าน 1 อีกครั้ง คะแนนอยู่ด้านบน และความเห็นของครูอยู่ในส่วนความคิดเห็นด้านล่าง"
      : "Open Homework 1 again. The score is at the top, and the teacher's comment is in the comments below.",

  // The sample (demo/seeds/hand-in-work.ts)
  homeworkTitle: (language: Language) =>
    language === "th" ? "การบ้าน 1" : "Homework 1",
  homeworkDescription: (language: Language) =>
    language === "th"
      ? "<p>พืชต้องการอะไรบ้างเพื่อเจริญเติบโต? ตอบ 2–3 ประโยค</p>"
      : "<p>What do plants need to grow? Answer in two or three sentences.</p>",

  // What the fake teacher writes (demo/server/handlers/topics/hand-in-work.ts)
  teacherComment: (language: Language) =>
    language === "th"
      ? "<p>เก่งมาก! อธิบายได้ชัดเจนว่าพืชต้องการแสงแดด น้ำ และอากาศ ครั้งหน้าลองยกตัวอย่างจากการทดลองในห้องด้วยนะ</p>"
      : "<p>Great work! You explained clearly that plants need sunlight, water and air. Next time, add an example from our class experiment.</p>",
};
