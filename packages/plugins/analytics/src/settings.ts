import type { SettingsStore } from "@rinf/core";

export interface AnalyticsSettings {
  /** When false, the public recording endpoint reports feature_disabled. */
  enabled: boolean;
}

export const ANALYTICS_SETTING_KEYS = {
  enabled: "analytics.enabled",
} as const;

export const DEFAULT_ANALYTICS_SETTINGS: AnalyticsSettings = {
  enabled: false,
};

async function readBool(store: SettingsStore, key: string, fallback: boolean): Promise<boolean> {
  const value = await store.get(key);
  if (value === null) return fallback;
  return value === "true" || value === "1";
}

export async function getAnalyticsSettings(store: SettingsStore): Promise<AnalyticsSettings> {
  const enabled = await readBool(
    store,
    ANALYTICS_SETTING_KEYS.enabled,
    DEFAULT_ANALYTICS_SETTINGS.enabled
  );
  return { enabled };
}
