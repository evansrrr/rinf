/**
 * Machine-readable auth failures.
 *
 * The plugin used to return English sentences, which made two things impossible:
 * translating the UI (the copy lived in the data layer) and telling apart two
 * failures that happened to read the same. Every failure the UI has to show is a
 * code now; the app owns the words.
 */
export type AuthErrorCode =
  | "username_required"
  | "username_length"
  | "username_characters"
  | "username_taken"
  | "password_too_short"
  | "password_incorrect"
  | "user_not_found"
  | "email_invalid"
  | "email_taken";
