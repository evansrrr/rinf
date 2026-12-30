import { z } from "@hono/zod-openapi";

export const oauthProviderIdSchema = z
  .enum(["github", "google", "oidc"])
  .openapi("OAuthProviderId", { description: "Built-in OAuth / SSO provider identifier." });

export const oauthProviderStatusSchema = z
  .object({
    id: oauthProviderIdSchema,
    displayName: z.string().openapi({ example: "GitHub" }),
    enabled: z.boolean().openapi({ description: "Enabled in deployment settings." }),
    configured: z.boolean().openapi({ description: "Client credentials are present in the environment." }),
    ready: z
      .boolean()
      .openapi({ description: "True when the provider is both enabled and configured." }),
  })
  .openapi("OAuthProviderStatus");

export const siteCapabilitiesSchema = z
  .object({
    auth: z.object({
      enabled: z.boolean().openapi({
        description:
          "False for a pure-anonymous deployment. When false, all account endpoints return feature_disabled.",
      }),
      anonymousPosting: z.boolean().openapi({
        description: "Whether signed-out visitors may create posts.",
      }),
      passwordLogin: z.boolean().openapi({ description: "Username + password login/registration are available." }),
      emailLogin: z.boolean().openapi({
        description: "Email verification-code login and code requests (purpose=login) are available.",
      }),
      oauthProviders: z.array(oauthProviderStatusSchema),
      profile: z.object({
        nickname: z.boolean().openapi({ description: "Display name is editable and meaningful." }),
        bio: z.boolean().openapi({ description: "Bio is editable and shown on profiles." }),
        avatar: z.boolean().openapi({ description: "Avatars are enabled in settings." }),
        avatarUpload: z.boolean().openapi({
          description: "Avatar uploading is available (requires both the setting and the R2 binding).",
        }),
        userPage: z.boolean().openapi({ description: "Public user profile endpoints are available." }),
      }),
      deletion: z.object({
        purgeContent: z
          .boolean()
          .openapi({ description: "When true, deleting an account also deletes its posts and comments." }),
      }),
    }),
    comments: z.object({
      allowAnonymous: z.boolean().openapi({ description: "Whether signed-out visitors may comment." }),
    }),
    markdown: z.object({
      enabled: z.boolean().openapi({
        description: "When true, contentHtml is rendered Markdown; otherwise it is escaped plain text.",
      }),
    }),
    moderation: z.object({
      prePublishReview: z.boolean().openapi({
        description: "When true, new posts (and author edits) wait in the moderation queue.",
      }),
    }),
    analytics: z.object({
      enabled: z.boolean().openapi({
        description:
          "When true, the public analytics recording endpoint accepts page_view and post_view events.",
      }),
    }),
    uploads: z.object({
      avatarMaxBytes: z.number().int().positive().openapi({ example: 2097152 }),
    }),
  })
  .openapi("SiteCapabilities");

export type SiteCapabilities = z.infer<typeof siteCapabilitiesSchema>;

export const siteResponseSchema = z
  .object({
    site: z.object({
      name: z.string().openapi({ example: "rinf" }),
      apiVersion: z.literal("v1"),
    }),
    capabilities: siteCapabilitiesSchema,
  })
  .openapi("SiteResponse");
