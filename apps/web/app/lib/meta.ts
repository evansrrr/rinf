import type { MetaFunction } from "react-router";
import {
  createTranslator,
  DEFAULT_LOCALE,
  isLocale,
  type Locale,
  type MessageKey,
} from "@rinf/i18n";

export const SITE_NAME = "rinf";

/**
 * The root loader resolves the request locale, and every matched route can read
 * its data — that is how a page title knows which language to render in without
 * threading the locale through each loader.
 */
export function localeFromMatches(matches: Array<{ id: string; data?: unknown }>): Locale {
  for (const match of matches) {
    if (match.id !== "root") continue;
    const data = match.data as { locale?: string } | undefined;
    if (isLocale(data?.locale)) return data.locale;
  }
  return DEFAULT_LOCALE;
}

/** `"<page> · rinf"`, translated. React Router keeps the deepest title. */
export function pageMeta(titleKey: MessageKey, descriptionKey?: MessageKey): MetaFunction {
  return ({ matches }) => {
    const t = createTranslator(localeFromMatches(matches));
    const tags: Array<{ title: string } | { name: string; content: string }> = [
      { title: `${t(titleKey)} · ${SITE_NAME}` },
    ];
    if (descriptionKey) {
      tags.push({ name: "description", content: t(descriptionKey) });
    }
    return tags;
  };
}

/** Root defaults, used by any route that does not set its own title. */
export const rootMeta: MetaFunction = ({ matches }) => [
  { title: SITE_NAME },
  { name: "description", content: createTranslator(localeFromMatches(matches))("sidebar.aboutBody") },
];
