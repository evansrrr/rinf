import type { Locale } from "./locale";
import { en } from "./messages/en";
import { zhCN } from "./messages/zh-CN";

/** Every key the UI can ask for, derived from the English dictionary. */
export type MessageKey = keyof typeof en;

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = {
  en,
  "zh-CN": zhCN,
};

export type TranslateVars = Record<string, string | number>;

/** Resolves a key for one locale. Returned by `useT()` and `createTranslator()`. */
export type Translator = (key: MessageKey, vars?: TranslateVars) => string;

/** Fills `{name}` placeholders; unknown placeholders are left untouched. */
export function format(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  );
}

/** Builds a translator for use outside React (loaders, `meta`). */
export function createTranslator(locale: Locale): Translator {
  const messages = DICTIONARIES[locale] ?? en;
  return (key, vars) => format(messages[key] ?? en[key] ?? key, vars);
}
