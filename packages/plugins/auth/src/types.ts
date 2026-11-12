export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

/** Compression tier applied to uploaded avatars (deployer/admin-controlled). */
export type AvatarCompressionTier = "small" | "medium" | "large";

/**
 * Feature flags for the account system. Every toggleable capability — profile
 * fields, credential methods, OAuth connectors, anonymous posting — maps to a
 * `SettingsStore` key under the `auth.*` namespace. `username` is the only
 * field that is always present and never gated.
 */
export interface AuthSettings {
  enabled: boolean;
  anonymousPosting: boolean;
  profile: {
    nickname: boolean;
    bio: boolean;
    avatar: boolean;
    avatarCompression: boolean;
    /** Compression tier applied to avatars; set by admins, not end users. */
    avatarCompressionTier: AvatarCompressionTier;
    userPage: boolean;
  };
  credential: {
    password: boolean;
    email: boolean;
  };
  connector: {
    github: boolean;
    google: boolean;
  };
  verification: {
    rateLimit: boolean;
    emailMinuteMax: number;
    emailDayMax: number;
    ipMinuteMax: number;
    ipHourMax: number;
  };
  login: {
    rateLimit: boolean;
    maxAttempts: number;
    windowMinutes: number;
  };
  deletion: {
    purgeContent: boolean;
  };
}
