import { Language } from "../../interfaces";

export const quizLiveLanguage = {
  pageTitle: (language: Language) =>
    language === "th" ? "ควิซสด" : "Live quiz",
  liveTag: (language: Language) => (language === "th" ? "สด" : "Live"),

  // The code box on /welcome
  joinBoxTitle: (language: Language) =>
    language === "th" ? "เข้าร่วมควิซสด" : "Join a live quiz",
  joinBoxDescription: (language: Language) =>
    language === "th"
      ? "พิมพ์รหัส 6 หลักบนจอของครู"
      : "Type the 6-digit code on the teacher's screen",
  codeLabel: (language: Language) =>
    language === "th" ? "รหัสควิซสด 6 หลัก" : "6-digit live quiz code",
  join: (language: Language) => (language === "th" ? "เข้าร่วม" : "Join"),
  joining: (language: Language) =>
    language === "th" ? "กำลังเข้าร่วม…" : "Joining…",

  // Looking the game up
  loading: (language: Language) =>
    language === "th" ? "กำลังโหลดเกม…" : "Loading the game…",
  notFound: (language: Language) =>
    language === "th"
      ? "ไม่พบเกมนี้ ตรวจรหัสอีกครั้ง"
      : "No game found. Check the code and try again",
  closed: (language: Language) =>
    language === "th" ? "เกมนี้จบแล้ว" : "This game has ended",
  loadFailed: (language: Language) =>
    language === "th"
      ? "โหลดเกมไม่สำเร็จ ลองอีกครั้ง"
      : "Could not load the game. Try again",
  retry: (language: Language) =>
    language === "th" ? "ลองอีกครั้ง" : "Try again",
  backToStart: (language: Language) =>
    language === "th" ? "กลับหน้าแรก" : "Back to the start",

  // A guest in a public game
  nicknameTitle: (language: Language) =>
    language === "th" ? "ตั้งชื่อเล่นของคุณ" : "Pick a nickname",
  nicknameDescription: (language: Language) =>
    language === "th"
      ? "ชื่อนี้จะขึ้นบนจอของครู"
      : "It shows on the teacher's screen",
  nicknameLabel: (language: Language) =>
    language === "th" ? "ชื่อเล่น" : "Nickname",
  nicknameRule: (language: Language, min: number, max: number) =>
    language === "th" ? `${min}–${max} ตัวอักษร` : `${min}–${max} characters`,
  nicknameNeedsLetter: (language: Language) =>
    language === "th"
      ? "ใส่ตัวอักษรหรือตัวเลขอย่างน้อย 1 ตัว"
      : "Use at least one letter or number",
  /** Under a failed signed-in join in a public game. */
  playAsGuest: (language: Language) =>
    language === "th" ? "หรือเล่นแบบผู้เยี่ยมชม" : "Or play as a guest",

  // A class game
  notEnrolled: (language: Language) =>
    language === "th"
      ? "เกมนี้เป็นของห้องเรียนอื่น"
      : "This game is for another class",
  scanOrSignIn: (language: Language) =>
    language === "th"
      ? "สแกนคิวอาร์โค้ดบนจอของครู หรือเข้าสู่ห้องเรียนของคุณก่อน"
      : "Scan the QR code on the teacher's screen, or sign in to your class first",
  signInToClass: (language: Language) =>
    language === "th" ? "เข้าสู่ห้องเรียน" : "Sign in to my class",
  pickYourName: (language: Language) =>
    language === "th" ? "แตะชื่อของคุณเพื่อเข้าร่วม" : "Tap your name to join",
  searchPlaceholder: (language: Language) =>
    language === "th" ? "ค้นหาชื่อหรือเลขที่" : "Search name or number",
  noStudentsFound: (language: Language) =>
    language === "th" ? "ไม่พบนักเรียน" : "No students found",
  numberShort: (language: Language) => (language === "th" ? "เลขที่" : "No."),
  joinFailed: (language: Language) =>
    language === "th"
      ? "เข้าร่วมไม่สำเร็จ ลองอีกครั้ง"
      : "Could not join. Try again",
  gameFull: (language: Language) =>
    language === "th"
      ? "เกมนี้มีผู้เล่นเต็มแล้ว"
      : "This game is full",

  // Connection
  connecting: (language: Language) =>
    language === "th" ? "กำลังเชื่อมต่อ…" : "Connecting…",
  reconnecting: (language: Language) =>
    language === "th" ? "กำลังเชื่อมต่อใหม่…" : "Reconnecting…",
  kicked: (language: Language) =>
    language === "th"
      ? "ครูนำคุณออกจากเกมนี้แล้ว"
      : "The teacher removed you from this game",
  gone: (language: Language) =>
    language === "th" ? "เกมนี้จบแล้ว" : "This game is over",

  // Waiting in the lobby
  youreIn: (language: Language, name: string) =>
    language === "th" ? `เข้าร่วมแล้ว ${name}!` : `You're in, ${name}!`,
  lookAtScreen: (language: Language) =>
    language === "th"
      ? "ดูที่จอใหญ่ เกมจะเริ่มเร็ว ๆ นี้"
      : "Look at the big screen. The game starts soon.",

  // While playing: the strip under the header
  waitingForTeacher: (language: Language) =>
    language === "th" ? "กำลังรอครู…" : "Waiting for the teacher…",
  paused: (language: Language) =>
    language === "th" ? "ครูหยุดเกมไว้ชั่วคราว" : "The teacher paused the game",

  // Get ready
  questionOf: (language: Language, n: number, total: number) =>
    language === "th" ? `ข้อที่ ${n} จาก ${total}` : `Question ${n} of ${total}`,
  questionShort: (_language: Language, n: number, total: number) =>
    `${n} / ${total}`,
  getReady: (language: Language) =>
    language === "th" ? "เตรียมตัว!" : "Get ready!",

  // Phone sound
  muteSound: (language: Language) => (language === "th" ? "ปิดเสียง" : "Mute sound"),
  unmuteSound: (language: Language) => (language === "th" ? "เปิดเสียง" : "Turn sound on"),

  // A video or sound clip
  watchTag: (language: Language) => (language === "th" ? "ดูจอ" : "Watch"),
  watchBigScreen: (language: Language) =>
    language === "th" ? "ดูที่จอใหญ่" : "Watch the big screen",
  answersAfterClip: (language: Language) =>
    language === "th"
      ? "คำตอบจะขึ้นที่นี่เมื่อคลิปจบ"
      : "The answers show up here when the clip ends.",
  playClip: (language: Language) =>
    language === "th" ? "เล่นคลิปบนมือถือ" : "Play the clip on my phone",
  mediaFailed: (language: Language) =>
    language === "th" ? "เปิดไฟล์นี้ไม่ได้" : "This file could not be opened",

  // A question
  secondsLeft: (language: Language, s: number) =>
    language === "th" ? `${s} วิ` : `${s} s`,
  readOnBigScreen: (language: Language) =>
    language === "th"
      ? "อ่านคำถามบนจอใหญ่"
      : "Read the question on the big screen",
  pickAllThatApply: (language: Language) =>
    language === "th"
      ? "เลือกได้มากกว่าหนึ่งข้อ แล้วกดส่ง"
      : "Pick every right answer, then Send",
  typeYourAnswer: (language: Language) =>
    language === "th"
      ? "พิมพ์คำตอบ แล้วกดส่ง"
      : "Type your answer, then Send",
  choiceLabel: (language: Language, letter: string) =>
    language === "th" ? `ตัวเลือก ${letter}` : `Choice ${letter}`,
  blankLabel: (language: Language, n: number) =>
    language === "th" ? `ช่องที่ ${n}` : `Blank ${n}`,
  send: (language: Language) => (language === "th" ? "ส่ง" : "Send"),
  sending: (language: Language) =>
    language === "th" ? "กำลังส่ง…" : "Sending…",
  sendFailed: (language: Language) =>
    language === "th"
      ? "ส่งคำตอบไม่สำเร็จ ลองอีกครั้ง"
      : "Could not send that answer. Try again",
  pictureAlt: (language: Language) =>
    language === "th" ? "รูปของคำถาม" : "The question's picture",
  tapToZoom: (language: Language) =>
    language === "th" ? "แตะเพื่อขยาย" : "Tap to zoom",
  openPdf: (language: Language) =>
    language === "th" ? "เปิด PDF" : "Open the PDF",

  // Sent, time's up
  answerSent: (language: Language) =>
    language === "th" ? "ส่งคำตอบแล้ว" : "Answer sent",
  waitForOthers: (language: Language) =>
    language === "th"
      ? "รอเพื่อน ๆ ตอบให้ครบ"
      : "Waiting for everyone else",
  yourAnswer: (language: Language) =>
    language === "th" ? "คำตอบของคุณ" : "Your answer",
  timesUp: (language: Language) =>
    language === "th" ? "หมดเวลา!" : "Time's up!",
  noAnswerSent: (language: Language) =>
    language === "th"
      ? "ข้อนี้ไม่ได้ส่งคำตอบ"
      : "No answer was sent for this one",

  // The answer and the leaderboard
  correct: (language: Language) => (language === "th" ? "ถูกต้อง" : "Correct"),
  partlyCorrect: (language: Language) =>
    language === "th" ? "ถูกบางส่วน" : "Partly right",
  wrong: (language: Language) =>
    language === "th" ? "ยังไม่ถูก" : "Not this time",
  noAnswer: (language: Language) =>
    language === "th" ? "ไม่ได้ตอบ" : "No answer",
  pointsWon: (_language: Language, n: number) => `+ ${n.toLocaleString()}`,
  pointsSplit: (language: Language, base: number, speed: number) =>
    language === "th"
      ? `คำตอบ ${base.toLocaleString()} · ความเร็ว ${speed.toLocaleString()}`
      : `${base.toLocaleString()} for the answer · ${speed.toLocaleString()} for speed`,
  theAnswer: (language: Language) =>
    language === "th" ? "คำตอบที่ถูก" : "The answer",
  youArePlace: (language: Language, place: number) =>
    language === "th"
      ? `คุณอยู่อันดับที่ ${place}`
      : `You are ${ordinal(place)}`,
  aheadOf: (language: Language, gap: number, name: string) =>
    language === "th"
      ? `นำ ${name} อยู่ ${gap.toLocaleString()} คะแนน`
      : `${gap.toLocaleString()} ahead of ${name}`,
  behind: (language: Language, gap: number, name: string) =>
    language === "th"
      ? `ตามหลัง ${name} อยู่ ${gap.toLocaleString()} คะแนน`
      : `${gap.toLocaleString()} behind ${name}`,
  points: (language: Language, n: number) =>
    language === "th"
      ? `${n.toLocaleString()} คะแนน`
      : n === 1
        ? "1 point"
        : `${n.toLocaleString()} points`,

  // The end
  finalPlace: (language: Language, place: number) =>
    language === "th"
      ? `คุณได้อันดับที่ ${place}`
      : `You finished ${ordinal(place)}`,
  topPlayers: (language: Language) =>
    language === "th" ? "อันดับสูงสุด" : "Top players",
  thanksForPlaying: (language: Language) =>
    language === "th" ? "ขอบคุณที่ร่วมเล่น!" : "Thanks for playing!",

  // The self-paced quiz while the teacher plays it live (server 409 QUIZ_LIVE_RUNNING)
  selfPacedLiveRunning: (language: Language) =>
    language === "th"
      ? "ครูกำลังเล่นแบบทดสอบนี้แบบสดอยู่ เข้าร่วมด้วยรหัสบนจอของครู"
      : "Your teacher is playing this quiz live. Join with the code on the teacher's screen",
  selfPacedSavePaused: (language: Language) =>
    language === "th"
      ? "ครูกำลังเล่นแบบทดสอบนี้แบบสดอยู่ คำตอบของคุณยังอยู่ครบ และจะบันทึกต่อเมื่อเกมสดจบ"
      : "Your teacher is playing this quiz live. Your answers are kept and saving resumes when the live game ends",
  selfPacedSaveBadge: (language: Language) =>
    language === "th"
      ? "รอเกมสดจบจึงจะบันทึก"
      : "Saving after the live game",
};

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st … */
function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}
