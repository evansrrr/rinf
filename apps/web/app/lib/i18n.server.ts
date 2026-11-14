import { isLocale, resolveLocale, type Locale } from "@rinf/i18n";
import { readCookie } from "@rinf/plugin-auth";

/** Cookie holding the visitor's explicit language choice. */
export const LOCALE_COOKIE = "rinf_locale";

/** One year; the choice is a preference, not a session. */
const LOCALE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/**
 * The locale for this request: an explicit choice wins, then `Accept-Language`,
 * then the default. Resolved on the server so the first paint is already in the
 * right language (no flash of English before hydration).
 */
export function requestLocale(request: Request): Locale {
  return resolveLocale(
    readCookie(request, LOCALE_COOKIE),
    request.headers.get("Accept-Language")
  );
}

/** `Set-Cookie` value persisting a language choice. Readable by script on purpose. */
export function localeCookie(locale: Locale, secure: boolean): string {
  const parts = [
    `${LOCALE_COOKIE}=${locale}`,
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${LOCALE_MAX_AGE_SECONDS}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/**
 * Only same-origin relative redirects are honoured, so `?redirect=` cannot be
 * used as an open redirect off the back of a language switch.
 */
export function safeRedirect(target: string | null, fallback = "/"): string {
  if (!target) return fallback;
  if (!target.startsWith("/") || target.startsWith("//")) return fallback;
  return target;
}

export { isLocale };
