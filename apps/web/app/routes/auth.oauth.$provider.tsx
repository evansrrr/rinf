import { redirect } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import {
  buildRedirectUri,
  getProvider,
  getProviderConfig,
  isProviderReady,
  startOAuth,
} from "@rinf/plugin-oauth";
import { oauthSettings } from "../plugins.server";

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
  const redirectTo = url.searchParams.get("redirect_to") ?? "/";

  const authorizeUrl = await startOAuth(db, provider, config, redirectUri, redirectTo);
  return redirect(authorizeUrl);
}

export default function OAuthStart() {
  return null;
}
