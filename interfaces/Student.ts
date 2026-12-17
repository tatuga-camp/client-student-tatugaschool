export interface Student {
  id: string;
  createAt: Date;
  updateAt: Date;
  title: string;
  firstName: string;
  lastName: string;
  photo: string;
  blurHash?: string;
  number: string;
  schoolId: string;
  classId: string;
  /** The class locks names, photos and passwords. Only the signed-in student has it. */
  isProfileLocked?: boolean;
}

export type Language = "en" | "th";
