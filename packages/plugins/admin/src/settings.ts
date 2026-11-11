import type { SettingsStore } from "@rinf/core";

export const MODERATION_SETTING_KEYS = {
  prePublishReview: "moderation.pre_publish_review",
} as const;

export interface ModerationSettings {
  prePublishReview: boolean;
}

export const DEFAULT_MODERATION_SETTINGS: ModerationSettings = {
  prePublishReview: false,
};

export async function getModerationSettings(store: SettingsStore): Promise<ModerationSettings> {
  const value = await store.get(MODERATION_SETTING_KEYS.prePublishReview);
  const prePublishReview = value === "true" || value === "1";
  return { prePublishReview };
}
