import { createRoute } from "@hono/zod-openapi";
import { MAX_AVATAR_BYTES } from "@rinf/core";
import { siteResponseSchema } from "@rinf/contracts";
import { listProviderStatuses } from "@rinf/plugin-oauth";
import type { ApiApp } from "../openapi";
import { apiPath, jsonResponse, standardErrors } from "../openapi";
import {
  analyticsSettings,
  authSettings,
  commentSettings,
  markdownSettings,
  moderationSettings,
  oauthSettings,
} from "../services";

const siteRoute = createRoute({
  method: "get",
  path: apiPath("/site"),
  tags: ["Site"],
  summary: "Site metadata and feature capabilities",
  description:
    "Public. Returns the API version and the deployment's effective feature flags (auth methods, OAuth providers, anonymous posting/commenting, Markdown, moderation, uploads) so a frontend can adapt without hard-coding admin settings.",
  responses: {
    200: jsonResponse("Site metadata and capabilities.", siteResponseSchema),
    ...standardErrors(),
  },
});

export function registerSiteRoutes(api: ApiApp): void {
  api.openapi(siteRoute, async (c) => {
    const db = c.get("db");
    const env = c.env;
    const [auth, comments, markdown, moderation, oauth, analytics] = await Promise.all([
      authSettings(db),
      commentSettings(db),
      markdownSettings(db),
      moderationSettings(db),
      oauthSettings(db),
      analyticsSettings(db),
    ]);

    const authEnabled = auth.enabled;
    const effectiveOAuth = authEnabled
      ? oauth
      : { github: false, google: false, oidc: false };
    const oauthProviders = listProviderStatuses(env, effectiveOAuth).map((provider) => ({
      id: provider.id,
      displayName: provider.displayName,
      enabled: provider.enabled,
      configured: provider.configured,
      ready: provider.enabled && provider.configured,
    }));

    return c.json(
      {
        site: {
          name: env.RINF_SITE_NAME?.trim() || "rinf",
          apiVersion: "v1" as const,
        },
        capabilities: {
          auth: {
            enabled: authEnabled,
            anonymousPosting: auth.anonymousPosting,
            passwordLogin: authEnabled && auth.credential.password,
            emailLogin: authEnabled && auth.credential.email,
            oauthProviders,
            profile: authEnabled
              ? {
                  nickname: auth.profile.nickname,
                  bio: auth.profile.bio,
                  avatar: auth.profile.avatar,
                  avatarUpload: Boolean(env.AVATARS) && auth.profile.avatar,
                  userPage: auth.profile.userPage,
                }
              : {
                  nickname: false,
                  bio: false,
                  avatar: false,
                  avatarUpload: false,
                  userPage: false,
                },
            deletion: { purgeContent: auth.deletion.purgeContent },
          },
          comments: { allowAnonymous: comments.allowAnonymous },
          markdown: { enabled: markdown.enabled },
          moderation: { prePublishReview: moderation.prePublishReview },
          analytics: { enabled: analytics.enabled },
          uploads: { avatarMaxBytes: MAX_AVATAR_BYTES },
        },
      },
      200
    );
  });
}
