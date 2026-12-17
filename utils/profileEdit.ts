export function nameEditError(name: {
  title: string;
  firstName: string;
  lastName: string;
}): "required" | null {
  const blank = [name.title, name.firstName, name.lastName].some(
    (value) => value.trim() === "",
  );
  return blank ? "required" : null;
}

/** The teacher locked the class after this page was loaded. */
export function isProfileLockedError(error: unknown): boolean {
  const { statusCode, message } = (error ?? {}) as {
    statusCode?: unknown;
    message?: unknown;
  };
  return (
    statusCode === 403 && String(message).includes("locked student profiles")
  );
}

export function passwordChangeError(
  password: string,
  confirm: string,
): "required" | "mismatch" | null {
  if (password === "") return "required";
  if (password !== confirm) return "mismatch";
  return null;
}
