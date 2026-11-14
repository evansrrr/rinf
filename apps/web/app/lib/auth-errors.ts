import type { MessageKey, Translator } from "@rinf/i18n";
import type { AuthErrorCode } from "@rinf/plugin-auth";

/**
 * Route-level failures that never reach the auth plugin (they are decided before
 * or around it). Kept in the same map so one call site covers every case.
 */
export type RouteAuthError =
  | "missing_credentials"
  | "invalid_credentials"
  | "invalid_email"
  | "invalid_code"
  | "weak_password"
  | "no_account"
  | "email_failed"
  | "rate_limited"
  | "avatar_disabled"
  | "avatar_too_large"
  | "avatar_unsupported"
  | "confirm_mismatch";

const MESSAGE_KEYS: Record<AuthErrorCode | RouteAuthError, MessageKey> = {
  username_required: "auth.error.usernameRequired",
  username_length: "auth.error.usernameLength",
  username_characters: "auth.error.usernameCharacters",
  username_taken: "auth.error.usernameTaken",
  password_too_short: "auth.error.passwordTooShort",
  password_incorrect: "auth.error.passwordIncorrect",
  user_not_found: "auth.error.userNotFound",
  email_invalid: "auth.error.emailInvalid",
  email_taken: "auth.error.emailTaken",

  missing_credentials: "auth.error.missingCredentials",
  invalid_credentials: "auth.error.invalidCredentials",
  invalid_email: "auth.error.emailInvalid",
  invalid_code: "auth.error.invalidCode",
  weak_password: "auth.error.passwordTooShort",
  no_account: "auth.error.userNotFound",
  email_failed: "auth.error.emailFailed",
  rate_limited: "auth.error.rateLimited",
  avatar_disabled: "auth.profile.avatarDisabled",
  avatar_too_large: "auth.profile.avatarTooLarge",
  avatar_unsupported: "auth.profile.avatarUnsupported",
  confirm_mismatch: "auth.account.confirmMismatch",
};

/**
 * Turns an auth failure code into localised copy. Codes are the contract between
 * the auth plugin and the UI: the plugin never returns prose, so a translation
 * cannot silently diverge from the check that produced it.
 */
export function authErrorMessage(t: Translator, code: string | null | undefined): string | null {
  if (!code) return null;
  const key = MESSAGE_KEYS[code as AuthErrorCode | RouteAuthError];
  return key ? t(key) : t("auth.error.generic");
}
