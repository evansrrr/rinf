/** Identifiers for the built-in OAuth / SSO providers. */
export type OAuthProviderId = "github" | "google" | "oidc";

/** Normalized identity returned by a provider after exchanging an auth code. */
export interface OAuthIdentity {
  provider: OAuthProviderId;
  /** Provider-assigned, stable user identifier (e.g. GitHub id, OIDC `sub`). */
  providerId: string;
  /** A candidate username derived from the provider profile. */
  username: string;
  displayName?: string;
  email?: string;
  avatarUrl?: string;
}

/** Client credentials configured by the deployer via Worker environment variables. */
export interface OAuthClientConfig {
  clientId: string;
  clientSecret: string;
  /** OpenID Connect issuer URL (OIDC only). */
  issuer?: string;
}

/** Environment variables the deployer sets to enable a provider. */
export interface OAuthEnv {
  OAUTH_GITHUB_CLIENT_ID?: string;
  OAUTH_GITHUB_CLIENT_SECRET?: string;
  OAUTH_GOOGLE_CLIENT_ID?: string;
  OAUTH_GOOGLE_CLIENT_SECRET?: string;
  OAUTH_OIDC_ISSUER?: string;
  OAUTH_OIDC_CLIENT_ID?: string;
  OAUTH_OIDC_CLIENT_SECRET?: string;
}

/** A provider implements the authorization-code flow for one external identity service. */
export interface OAuthProvider {
  id: OAuthProviderId;
  displayName: string;
  authorizeUrl(config: OAuthClientConfig, state: string, redirectUri: string): Promise<string>;
  exchange(config: OAuthClientConfig, code: string, redirectUri: string): Promise<OAuthIdentity>;
}

/** Combined readiness of a provider: enabled via settings AND configured via env. */
export interface OAuthProviderStatus {
  id: OAuthProviderId;
  displayName: string;
  enabled: boolean;
  configured: boolean;
}
