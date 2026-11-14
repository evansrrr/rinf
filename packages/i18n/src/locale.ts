/** Locales the UI ships with. Add a locale here, then a matching messages file. */
export const LOCALES = ["en", "zh-CN"] as const;

export type Locale = (typeof LOCALES)[number];

/** Used when neither the cookie nor `Accept-Language` picks a supported locale. */
export const DEFAULT_LOCALE: Locale = "en";

/** Names shown in the language switcher (each in its own language). */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  "zh-CN": "简体中文",
};

/** Short labels for the compact navbar toggle. */
export const LOCALE_SHORT_LABELS: Record<Locale, string> = {
  en: "EN",
  "zh-CN": "中",
};

export function isLocale(value: string | null | undefined): value is Locale {
  return Boolean(value) && (LOCALES as readonly string[]).includes(value as string);
}

/** The locale to switch to next, used by the two-state toggle. */
export function nextLocale(locale: Locale): Locale {
  const index = LOCALES.indexOf(locale);
  return LOCALES[(index + 1) % LOCALES.length];
}

/**
 * Picks a locale from an explicit preference (cookie) and then from the
 * `Accept-Language` header. Matching is deliberately coarse: any `zh-*` maps to
 * `zh-CN` and any `en-*` to `en`, which is what a school deployment needs.
 */
export function resolveLocale(preferred: string | null, acceptLanguage: string | null): Locale {
  if (isLocale(preferred)) return preferred;

  for (const part of (acceptLanguage ?? "").split(",")) {
    const tag = part.split(";")[0]?.trim().toLowerCase();
    if (!tag) continue;
    if (tag === "zh" || tag.startsWith("zh-")) return "zh-CN";
    if (tag === "en" || tag.startsWith("en-")) return "en";
  }

  return DEFAULT_LOCALE;
}
