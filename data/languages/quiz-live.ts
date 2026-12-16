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
  players: (language: Language, n: number) =>
    language === "th"
      ? `ผู้เล่น ${n} คน`
      : n === 1
        ? "1 player"
        : `${n} players`,
};
