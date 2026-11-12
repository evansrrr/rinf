import type { OAuthIdentity, OAuthProvider } from "../types";

interface GoogleUser {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
}

export const googleProvider: OAuthProvider = {
  id: "google",
  displayName: "Google",
  async authorizeUrl(config, state, redirectUri) {
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  },
  async exchange(config, code, redirectUri): Promise<OAuthIdentity> {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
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
      throw new Error(tokenData.error ?? "Failed to exchange Google authorization code.");
    }

    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const user = (await userRes.json()) as GoogleUser;

    return {
      provider: "google",
      providerId: user.sub,
      username: user.email?.split("@")[0] ?? user.sub,
      displayName: user.name,
      email: user.email,
      avatarUrl: user.picture,
    };
  },
};
