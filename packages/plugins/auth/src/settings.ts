import type { SettingsStore } from "@rinf/core";
import type { AuthSettings } from "./types";

export const AUTH_SETTING_KEYS = {
  enabled: "auth.enabled",
  anonymousPosting: "auth.anonymous_posting",
  profileNickname: "auth.profile.nickname",
  profileBio: "auth.profile.bio",
  profileAvatar: "auth.profile.avatar",
  profileAvatarCompression: "auth.profile.avatar_compression",
  profileUserPage: "auth.profile.user_page",
  credentialPassword: "auth.credential.password",
  credentialEmail: "auth.credential.email",
  connectorGithub: "auth.connector.github",
  connectorGoogle: "auth.connector.google",
  verificationRateLimit: "auth.verification.rate_limit",
  deletionPurgeContent: "auth.deletion.purge_content",
} as const;

export const DEFAULT_AUTH_SETTINGS: AuthSettings = {
  enabled: true,
  anonymousPosting: true,
  profile: { nickname: true, bio: true, avatar: true, avatarCompression: true, userPage: true },
  credential: { password: true, email: false },
  connector: { github: false, google: false },
  verification: { rateLimit: true },
  deletion: { purgeContent: false },
};

async function readBool(store: SettingsStore, key: string, fallback: boolean): Promise<boolean> {
  const value = await store.get(key);
  if (value === null) return fallback;
  return value === "true" || value === "1";
}

export async function getAuthSettings(store: SettingsStore): Promise<AuthSettings> {
  const [
    enabled,
    anonymousPosting,
    nickname,
    bio,
    avatar,
    avatarCompression,
    userPage,
    password,
    email,
    github,
    google,
    rateLimit,
    purgeContent,
  ] = await Promise.all([
    readBool(store, AUTH_SETTING_KEYS.enabled, DEFAULT_AUTH_SETTINGS.enabled),
    readBool(store, AUTH_SETTING_KEYS.anonymousPosting, DEFAULT_AUTH_SETTINGS.anonymousPosting),
    readBool(store, AUTH_SETTING_KEYS.profileNickname, DEFAULT_AUTH_SETTINGS.profile.nickname),
    readBool(store, AUTH_SETTING_KEYS.profileBio, DEFAULT_AUTH_SETTINGS.profile.bio),
    readBool(store, AUTH_SETTING_KEYS.profileAvatar, DEFAULT_AUTH_SETTINGS.profile.avatar),
    readBool(store, AUTH_SETTING_KEYS.profileAvatarCompression, DEFAULT_AUTH_SETTINGS.profile.avatarCompression),
    readBool(store, AUTH_SETTING_KEYS.profileUserPage, DEFAULT_AUTH_SETTINGS.profile.userPage),
    readBool(store, AUTH_SETTING_KEYS.credentialPassword, DEFAULT_AUTH_SETTINGS.credential.password),
    readBool(store, AUTH_SETTING_KEYS.credentialEmail, DEFAULT_AUTH_SETTINGS.credential.email),
    readBool(store, AUTH_SETTING_KEYS.connectorGithub, DEFAULT_AUTH_SETTINGS.connector.github),
    readBool(store, AUTH_SETTING_KEYS.connectorGoogle, DEFAULT_AUTH_SETTINGS.connector.google),
    readBool(store, AUTH_SETTING_KEYS.verificationRateLimit, DEFAULT_AUTH_SETTINGS.verification.rateLimit),
    readBool(store, AUTH_SETTING_KEYS.deletionPurgeContent, DEFAULT_AUTH_SETTINGS.deletion.purgeContent),
  ]);

  return {
    enabled,
    anonymousPosting,
    profile: { nickname, bio, avatar, avatarCompression, userPage },
    credential: { password, email },
    connector: { github, google },
    verification: { rateLimit },
    deletion: { purgeContent },
  };
}
