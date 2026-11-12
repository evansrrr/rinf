import type { OAuthIdentity, OAuthProvider } from "../types";

interface GitHubUser {
  id: number;
  login: string;
  name?: string | null;
  avatar_url?: string | null;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

async function fetchAccessToken(
  clientId: string,
  clientSecret: string,
  code: string,
  redirectUri: string
): Promise<string> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }),
  });
  const data = (await res.json()) as { access_token?: string; error?: string };
  if (!data.access_token) {
    throw new Error(data.error ?? "Failed to exchange GitHub authorization code.");
  }
  return data.access_token;
}

export const githubProvider: OAuthProvider = {
  id: "github",
  displayName: "GitHub",
  async authorizeUrl(config, state, redirectUri) {
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: redirectUri,
      state,
      scope: "read:user user:email",
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  },
  async exchange(config, code, redirectUri): Promise<OAuthIdentity> {
    const token = await fetchAccessToken(config.clientId, config.clientSecret, code, redirectUri);
    const headers = { Authorization: `Bearer ${token}`, "User-Agent": "rinf" };

    const userRes = await fetch("https://api.github.com/user", { headers });
    const user = (await userRes.json()) as GitHubUser;

    let email: string | undefined;
    try {
      const emailsRes = await fetch("https://api.github.com/user/emails", { headers });
      const emails = (await emailsRes.json()) as GitHubEmail[];
      const primary = emails.find((e) => e.primary && e.verified);
      email = primary?.email ?? emails.find((e) => e.verified)?.email;
    } catch {
      // Email is optional for linking; the account still works without it.
    }

    return {
      provider: "github",
      providerId: String(user.id),
      username: user.login,
      displayName: user.name ?? user.login,
      email,
      avatarUrl: user.avatar_url ?? undefined,
    };
  },
};
