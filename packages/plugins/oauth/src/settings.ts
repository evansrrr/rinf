import type { SettingsStore } from "@rinf/core";

export interface OAuthSettings {
  github: boolean;
  google: boolean;
  oidc: boolean;
}

export const OAUTH_SETTING_KEYS = {
  github: "oauth.github.enabled",
  google: "oauth.google.enabled",
  oidc: "oauth.oidc.enabled",
} as const;

export const DEFAULT_OAUTH_SETTINGS: OAuthSettings = {
  github: false,
  google: false,
  oidc: false,
};

async function readBool(store: SettingsStore, key: string, fallback: boolean): Promise<boolean> {
  const value = await store.get(key);
  if (value === null) return fallback;
  return value === "true" || value === "1";
}

export async function getOAuthSettings(store: SettingsStore): Promise<OAuthSettings> {
  const [github, google, oidc] = await Promise.all([
    readBool(store, OAUTH_SETTING_KEYS.github, DEFAULT_OAUTH_SETTINGS.github),
    readBool(store, OAUTH_SETTING_KEYS.google, DEFAULT_OAUTH_SETTINGS.google),
    readBool(store, OAUTH_SETTING_KEYS.oidc, DEFAULT_OAUTH_SETTINGS.oidc),
  ]);
  return { github, google, oidc };
}
