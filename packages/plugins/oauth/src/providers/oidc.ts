import type { OAuthIdentity, OAuthProvider } from "../types";

interface DiscoveryDoc {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
}

interface OidcUser {
  sub: string;
  preferred_username?: string;
  name?: string;
  email?: string;
  picture?: string;
}

/** In-memory cache of OIDC discovery documents, keyed by issuer. */
const discoveryCache = new Map<string, DiscoveryDoc>();

async function discover(issuer: string): Promise<DiscoveryDoc> {
  const cached = discoveryCache.get(issuer);
  if (cached) return cached;

  const url = `${issuer.replace(/\/+$/, "")}/.well-known/openid-configuration`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`OIDC discovery failed for issuer ${issuer} (HTTP ${res.status}).`);
  }
  const doc = (await res.json()) as DiscoveryDoc;
  discoveryCache.set(issuer, doc);
  return doc;
}

export const oidcProvider: OAuthProvider = {
  id: "oidc",
  displayName: "SSO",
  async authorizeUrl(config, state, redirectUri) {
    const doc = await discover(config.issuer ?? "");
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid profile email",
      state,
    });
    return `${doc.authorization_endpoint}?${params.toString()}`;
  },
  async exchange(config, code, redirectUri): Promise<OAuthIdentity> {
    const doc = await discover(config.issuer ?? "");

    const tokenRes = await fetch(doc.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenData.access_token) {
      throw new Error(tokenData.error ?? "Failed to exchange OIDC authorization code.");
    }

    const userRes = await fetch(doc.userinfo_endpoint, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const user = (await userRes.json()) as OidcUser;

    return {
      provider: "oidc",
      providerId: user.sub,
      username: user.preferred_username ?? user.email?.split("@")[0] ?? user.sub,
      displayName: user.name,
      email: user.email,
      avatarUrl: user.picture,
    };
  },
};
