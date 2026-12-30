import type { D1DatabaseLike } from "@rinf/core";
import { createSession, UserRepository, type UserRow } from "@rinf/plugin-auth";
import { OAuthAccountRepository } from "./accounts";
import { OAUTH_PROVIDERS } from "./providers";
import type { OAuthSettings } from "./settings";
import { consumeOAuthState, createOAuthState } from "./state";
import type {
  OAuthClientConfig,
  OAuthEnv,
  OAuthIdentity,
  OAuthProvider,
  OAuthProviderId,
  OAuthProviderStatus,
} from "./types";

/** Resolves a provider's client config from environment variables, or null if unconfigured. */
export function getProviderConfig(env: OAuthEnv, id: OAuthProviderId): OAuthClientConfig | null {
  switch (id) {
    case "github":
      return env.OAUTH_GITHUB_CLIENT_ID && env.OAUTH_GITHUB_CLIENT_SECRET
        ? { clientId: env.OAUTH_GITHUB_CLIENT_ID, clientSecret: env.OAUTH_GITHUB_CLIENT_SECRET }
        : null;
    case "google":
      return env.OAUTH_GOOGLE_CLIENT_ID && env.OAUTH_GOOGLE_CLIENT_SECRET
        ? { clientId: env.OAUTH_GOOGLE_CLIENT_ID, clientSecret: env.OAUTH_GOOGLE_CLIENT_SECRET }
        : null;
    case "oidc":
      return env.OAUTH_OIDC_CLIENT_ID && env.OAUTH_OIDC_CLIENT_SECRET && env.OAUTH_OIDC_ISSUER
        ? {
            clientId: env.OAUTH_OIDC_CLIENT_ID,
            clientSecret: env.OAUTH_OIDC_CLIENT_SECRET,
            issuer: env.OAUTH_OIDC_ISSUER,
          }
        : null;
  }
}

export function getProvider(id: string): OAuthProvider | undefined {
  return OAUTH_PROVIDERS.find((provider) => provider.id === id);
}

/** Readiness of every provider (enabled via settings AND configured via env). */
export function listProviderStatuses(
  env: OAuthEnv,
  settings: OAuthSettings
): OAuthProviderStatus[] {
  return OAUTH_PROVIDERS.map((provider) => ({
    id: provider.id,
    displayName: provider.displayName,
    enabled: settings[provider.id],
    configured: getProviderConfig(env, provider.id) !== null,
  }));
}

/** Whether a provider is ready to be shown/used on the login page. */
export function isProviderReady(env: OAuthEnv, settings: OAuthSettings, id: string): boolean {
  const provider = getProvider(id);
  if (!provider) return false;
  return settings[provider.id] && getProviderConfig(env, provider.id) !== null;
}

/**
 * Normalizes a candidate username. Preserves Unicode letters, digits,
 * underscores, and hyphens; everything else becomes an underscore. Falls back
 * to "user" if nothing remains.
 */
export function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return cleaned.length >= 2 ? cleaned : "user";
}

/** Ensures a username is unique by appending a numeric suffix on collision. */
export async function uniqueUsername(db: D1DatabaseLike, raw: string): Promise<string> {
  const users = new UserRepository(db);
  const base = sanitizeUsername(raw);
  let candidate = base;
  let suffix = 2;
  while (await users.findByUsername(candidate)) {
    candidate = `${base.slice(0, 28)}${suffix}`;
    suffix += 1;
  }
  return candidate;
}

/**
 * Finds the local user for an OAuth identity, linking or creating as needed:
 * 1. existing provider link, 2. email match, 3. new account.
 */
export async function findOrCreateUser(
  db: D1DatabaseLike,
  identity: OAuthIdentity
): Promise<{ user: UserRow; created: boolean }> {
  const accounts = new OAuthAccountRepository(db);
  const users = new UserRepository(db);

  const linked = await accounts.findByProvider(identity.provider, identity.providerId);
  if (linked) {
    const user = await users.findById(linked.user_id);
    if (user) return { user, created: false };
  }

  if (identity.email) {
    const email = identity.email.trim().toLowerCase();
    const existing = await users.findByEmail(email);
    if (existing) {
      await accounts.link(existing.id, identity.provider, identity.providerId);
      return { user: existing, created: false };
    }
  }

  const username = await uniqueUsername(db, identity.username);
  const user = await users.create({
    username,
    displayName: identity.displayName,
    email: identity.email?.trim().toLowerCase(),
    avatarUrl: identity.avatarUrl,
  });
  await accounts.link(user.id, identity.provider, identity.providerId);
  return { user, created: true };
}

/** Builds the OAuth redirect URI for a provider from the request origin. */
export function buildRedirectUri(origin: string, providerId: string): string {
  return `${origin}/auth/oauth/${providerId}/callback`;
}

/** Begins the flow: creates CSRF state and returns the provider's authorize URL. */
export async function startOAuth(
  db: D1DatabaseLike,
  provider: OAuthProvider,
  config: OAuthClientConfig,
  redirectUri: string,
  redirectTo: string,
  browserBinding: string
): Promise<string> {
  const state = await createOAuthState(db, redirectTo, browserBinding);
  return provider.authorizeUrl(config, state, redirectUri);
}

export type CompleteOAuthResult =
  | { ok: true; token: string; redirectTo: string }
  | { ok: false; error: string };

/** Completes the flow: validates state, exchanges the code, and creates a session. */
export async function completeOAuth(
  db: D1DatabaseLike,
  provider: OAuthProvider,
  config: OAuthClientConfig,
  callbackUrl: URL,
  redirectUri: string,
  browserBinding: string
): Promise<CompleteOAuthResult> {
  const code = callbackUrl.searchParams.get("code");
  const state = callbackUrl.searchParams.get("state");
  if (!code) return { ok: false, error: "missing_code" };

  const stateInfo = await consumeOAuthState(db, state ?? "", browserBinding);
  if (!stateInfo) return { ok: false, error: "invalid_state" };

  let identity: OAuthIdentity;
  try {
    identity = await provider.exchange(config, code, redirectUri);
  } catch {
    return { ok: false, error: "exchange_failed" };
  }

  const { user } = await findOrCreateUser(db, identity);
  const token = await createSession(db, user.id);
  return { ok: true, token, redirectTo: stateInfo.redirectTo };
}
