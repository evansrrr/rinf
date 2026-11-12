import { redirect } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { sessionCookie } from "@rinf/plugin-auth";
import {
  buildRedirectUri,
  completeOAuth,
  getProvider,
  getProviderConfig,
  isProviderReady,
} from "@rinf/plugin-oauth";
import { oauthSettings } from "../plugins.server";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export async function loader({ params, request, context }: LoaderFunctionArgs) {
  const env = context.cloudflare.env;
  const db = env.DB;
  const settings = await oauthSettings(db);

  const provider = getProvider(params.provider ?? "");
  if (!provider || !isProviderReady(env, settings, provider.id)) {
    throw new Response("Not Found", { status: 404 });
  }

  const config = getProviderConfig(env, provider.id);
  if (!config) throw new Response("Not Found", { status: 404 });

  const url = new URL(request.url);
  const redirectUri = buildRedirectUri(url.origin, provider.id);

  const result = await completeOAuth(db, provider, config, url, redirectUri);
  if (!result.ok) {
    return redirect(`/login?error=${result.error}`);
  }

  const secure = url.protocol === "https:";
  return redirect(result.redirectTo, {
    headers: { "Set-Cookie": sessionCookie(result.token, secure, SESSION_MAX_AGE_SECONDS) },
  });
}

export default function OAuthCallback() {
  return null;
}
