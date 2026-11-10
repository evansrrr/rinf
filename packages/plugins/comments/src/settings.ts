import type { SettingsStore } from "@rinf/core";

export interface CommentSettings {
  allowAnonymous: boolean;
}

export const COMMENT_SETTING_KEYS = {
  allowAnonymous: "comments.allow_anonymous",
} as const;

export const DEFAULT_COMMENT_SETTINGS: CommentSettings = {
  allowAnonymous: false,
};

async function readBool(store: SettingsStore, key: string, fallback: boolean): Promise<boolean> {
  const value = await store.get(key);
  if (value === null) return fallback;
  return value === "true" || value === "1";
}

export async function getCommentSettings(store: SettingsStore): Promise<CommentSettings> {
  const allowAnonymous = await readBool(
    store,
    COMMENT_SETTING_KEYS.allowAnonymous,
    DEFAULT_COMMENT_SETTINGS.allowAnonymous
  );
  return { allowAnonymous };
}
