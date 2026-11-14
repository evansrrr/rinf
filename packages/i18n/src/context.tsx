import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "./locale";
import { createTranslator, type Translator } from "./translate";

interface I18nValue {
  locale: Locale;
  t: Translator;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * Fallback used when a component renders outside the provider. That happens by
 * design for the root error boundary, which replaces the whole document and has
 * no loader data to read a locale from — an error page that itself throws would
 * be the worst possible outcome, so it degrades to the default language instead.
 */
const FALLBACK: I18nValue = { locale: DEFAULT_LOCALE, t: createTranslator(DEFAULT_LOCALE) };

/**
 * Provides the active locale and its translator to the tree. Mounted once in the
 * root layout, so server-rendered pages and client components translate from the
 * same value that was resolved from the request.
 */
export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo<I18nValue>(() => ({ locale, t: createTranslator(locale) }), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext) ?? FALLBACK;
}

/** Shorthand for components that only need to translate. */
export function useT(): Translator {
  return useI18n().t;
}
