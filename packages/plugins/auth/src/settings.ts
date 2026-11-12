import type { SettingsStore } from "@rinf/core";
import type { AuthSettings, AvatarCompressionTier } from "./types";

export const AUTH_SETTING_KEYS = {
  enabled: "auth.enabled",
  anonymousPosting: "auth.anonymous_posting",
  profileNickname: "auth.profile.nickname",
  profileBio: "auth.profile.bio",
  profileAvatar: "auth.profile.avatar",
  profileAvatarCompression: "auth.profile.avatar_compression",
  profileAvatarCompressionTier: "auth.profile.avatar_compression_tier",
  profileUserPage: "auth.profile.user_page",
  credentialPassword: "auth.credential.password",
  credentialEmail: "auth.credential.email",
  connectorGithub: "auth.connector.github",
  connectorGoogle: "auth.connector.google",
  verificationRateLimit: "auth.verification.rate_limit",
  verificationEmailMinuteMax: "auth.verification.email_minute_max",
  verificationEmailDayMax: "auth.verification.email_day_max",
  verificationIpMinuteMax: "auth.verification.ip_minute_max",
  verificationIpHourMax: "auth.verification.ip_hour_max",
  loginRateLimit: "auth.login.rate_limit",
  loginMaxAttempts: "auth.login.max_attempts",
  loginWindowMinutes: "auth.login.window_minutes",
  deletionPurgeContent: "auth.deletion.purge_content",
} as const;

export const DEFAULT_AUTH_SETTINGS: AuthSettings = {
  enabled: true,
  anonymousPosting: true,
  profile: {
    nickname: true,
    bio: true,
    avatar: true,
    avatarCompression: true,
    avatarCompressionTier: "medium",
    userPage: true,
  },
  credential: { password: true, email: false },
  connector: { github: false, google: false },
  verification: { rateLimit: true, emailMinuteMax: 1, emailDayMax: 5, ipMinuteMax: 5, ipHourMax: 20 },
  login: { rateLimit: true, maxAttempts: 5, windowMinutes: 15 },
  deletion: { purgeContent: false },
};

async function readBool(store: SettingsStore, key: string, fallback: boolean): Promise<boolean> {
  const value = await store.get(key);
  if (value === null) return fallback;
  return value === "true" || value === "1";
}

async function readInt(store: SettingsStore, key: string, fallback: number): Promise<number> {
  const value = await store.get(key);
  if (value === null) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

async function readAvatarTier(
  store: SettingsStore,
  key: string,
  fallback: AvatarCompressionTier
): Promise<AvatarCompressionTier> {
  const value = await store.get(key);
  return value === "small" || value === "medium" || value === "large" ? value : fallback;
}

export async function getAuthSettings(store: SettingsStore): Promise<AuthSettings> {
  const [
    enabled,
    anonymousPosting,
    nickname,
    bio,
    avatar,
    avatarCompression,
    avatarCompressionTier,
    userPage,
    password,
    email,
    github,
    google,
    rateLimit,
    emailMinuteMax,
    emailDayMax,
    ipMinuteMax,
    ipHourMax,
    loginRateLimit,
    loginMaxAttempts,
    loginWindowMinutes,
    purgeContent,
  ] = await Promise.all([
    readBool(store, AUTH_SETTING_KEYS.enabled, DEFAULT_AUTH_SETTINGS.enabled),
    readBool(store, AUTH_SETTING_KEYS.anonymousPosting, DEFAULT_AUTH_SETTINGS.anonymousPosting),
    readBool(store, AUTH_SETTING_KEYS.profileNickname, DEFAULT_AUTH_SETTINGS.profile.nickname),
    readBool(store, AUTH_SETTING_KEYS.profileBio, DEFAULT_AUTH_SETTINGS.profile.bio),
    readBool(store, AUTH_SETTING_KEYS.profileAvatar, DEFAULT_AUTH_SETTINGS.profile.avatar),
    readBool(store, AUTH_SETTING_KEYS.profileAvatarCompression, DEFAULT_AUTH_SETTINGS.profile.avatarCompression),
    readAvatarTier(store, AUTH_SETTING_KEYS.profileAvatarCompressionTier, DEFAULT_AUTH_SETTINGS.profile.avatarCompressionTier),
    readBool(store, AUTH_SETTING_KEYS.profileUserPage, DEFAULT_AUTH_SETTINGS.profile.userPage),
    readBool(store, AUTH_SETTING_KEYS.credentialPassword, DEFAULT_AUTH_SETTINGS.credential.password),
    readBool(store, AUTH_SETTING_KEYS.credentialEmail, DEFAULT_AUTH_SETTINGS.credential.email),
    readBool(store, AUTH_SETTING_KEYS.connectorGithub, DEFAULT_AUTH_SETTINGS.connector.github),
    readBool(store, AUTH_SETTING_KEYS.connectorGoogle, DEFAULT_AUTH_SETTINGS.connector.google),
    readBool(store, AUTH_SETTING_KEYS.verificationRateLimit, DEFAULT_AUTH_SETTINGS.verification.rateLimit),
    readInt(store, AUTH_SETTING_KEYS.verificationEmailMinuteMax, DEFAULT_AUTH_SETTINGS.verification.emailMinuteMax),
    readInt(store, AUTH_SETTING_KEYS.verificationEmailDayMax, DEFAULT_AUTH_SETTINGS.verification.emailDayMax),
    readInt(store, AUTH_SETTING_KEYS.verificationIpMinuteMax, DEFAULT_AUTH_SETTINGS.verification.ipMinuteMax),
    readInt(store, AUTH_SETTING_KEYS.verificationIpHourMax, DEFAULT_AUTH_SETTINGS.verification.ipHourMax),
    readBool(store, AUTH_SETTING_KEYS.loginRateLimit, DEFAULT_AUTH_SETTINGS.login.rateLimit),
    readInt(store, AUTH_SETTING_KEYS.loginMaxAttempts, DEFAULT_AUTH_SETTINGS.login.maxAttempts),
    readInt(store, AUTH_SETTING_KEYS.loginWindowMinutes, DEFAULT_AUTH_SETTINGS.login.windowMinutes),
    readBool(store, AUTH_SETTING_KEYS.deletionPurgeContent, DEFAULT_AUTH_SETTINGS.deletion.purgeContent),
  ]);

  return {
    enabled,
    anonymousPosting,
    profile: { nickname, bio, avatar, avatarCompression, avatarCompressionTier, userPage },
    credential: { password, email },
    connector: { github, google },
    verification: { rateLimit, emailMinuteMax, emailDayMax, ipMinuteMax, ipHourMax },
    login: { rateLimit: loginRateLimit, maxAttempts: loginMaxAttempts, windowMinutes: loginWindowMinutes },
    deletion: { purgeContent },
  };
}
