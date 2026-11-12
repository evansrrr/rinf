import type { SettingsStore } from "@rinf/core";

export interface MarkdownSettings {
  /** When true, posts and comments are authored and rendered as Markdown. */
  enabled: boolean;
}

export const MARKDOWN_SETTING_KEYS = {
  enabled: "markdown.enabled",
} as const;

export const DEFAULT_MARKDOWN_SETTINGS: MarkdownSettings = {
  enabled: false,
};

async function readBool(store: SettingsStore, key: string, fallback: boolean): Promise<boolean> {
  const value = await store.get(key);
  if (value === null) return fallback;
  return value === "true" || value === "1";
}

export async function getMarkdownSettings(store: SettingsStore): Promise<MarkdownSettings> {
  const enabled = await readBool(
    store,
    MARKDOWN_SETTING_KEYS.enabled,
    DEFAULT_MARKDOWN_SETTINGS.enabled
  );
  return { enabled };
}
