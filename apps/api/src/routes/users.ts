import { createRoute } from "@hono/zod-openapi";
import {
  listPostsQuerySchema,
  postListResponseSchema,
  userProfileResponseSchema,
  usernameParamSchema,
} from "@rinf/contracts";
import { PostRepository } from "@rinf/core";
import { notFound } from "../errors";
import { apiPath, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { serializePostSummary, serializeUserSummary } from "../serializers";
import { authSettings, commentCounts, engagementForPosts, userProfile } from "../services";

const profileRoute = createRoute({
  method: "get",
  path: apiPath("/users/{username}"),
  tags: ["Users"],
  summary: "Get a public user profile",
  description:
    "Returns a public profile summary. 404 when accounts or public user pages are disabled, or the user does not exist. The bio is null when the deployment hides profile bios.",
  request: { params: usernameParamSchema },
  responses: {
    200: jsonResponse("Public profile.", userProfileResponseSchema),
    ...standardErrors(),
  },
});

const userPostsRoute = createRoute({
  method: "get",
  path: apiPath("/users/{username}/posts"),
  tags: ["Users"],
  summary: "List published posts by a user",
  description: "Published posts authored by the user, newest first, paginated.",
  request: {
    params: usernameParamSchema,
    query: listPostsQuerySchema,
  },
  responses: {
    200: jsonResponse("Paginated posts.", postListResponseSchema),
    ...standardErrors(),
  },
});

export function registerUserRoutes(api: ApiApp): void {
  api.openapi(profileRoute, async (c) => {
    const db = c.get("db");
    const settings = await authSettings(db);
    if (!settings.enabled || !settings.profile.userPage) throw notFound("User not found.");

    const profile = await userProfile(db, c.req.valid("param").username);
    if (!profile) throw notFound("User not found.");

    const viewer = c.get("user");
    const summary = serializeUserSummary(profile, c.get("publicOrigin"))!;
    return c.json(
      {
        user: {
          ...summary,
          bio: settings.profile.bio ? profile.bio : null,
        },
        isOwnProfile: Boolean(viewer && viewer.id === profile.id),
      },
      200
    );
  });

  api.openapi(userPostsRoute, async (c) => {
    const db = c.get("db");
    const settings = await authSettings(db);
    if (!settings.enabled || !settings.profile.userPage) throw notFound("User not found.");

    const profile = await userProfile(db, c.req.valid("param").username);
    if (!profile) throw notFound("User not found.");

    const { page, pageSize } = c.req.valid("query");
    const rows = await new PostRepository(db).listByAuthor(
      profile.id,
      pageSize + 1,
      (page - 1) * pageSize
    );
    const hasMore = rows.length > pageSize;
    const posts = hasMore ? rows.slice(0, pageSize) : rows;
    const postIds = posts.map((post) => post.id);
    const viewer = c.get("user");
    const [engagement, counts] = await Promise.all([
      engagementForPosts(db, postIds, viewer?.id ?? null),
      commentCounts(db, postIds),
    ]);
    const origin = c.get("publicOrigin");

    return c.json(
      {
        items: posts.map((post) =>
          serializePostSummary(post, {
            author: profile,
            engagement: engagement.get(post.id) ?? {
              likeCount: 0,
              liked: false,
              bookmarked: false,
              subscribed: false,
            },
            commentCount: counts.get(post.id) ?? 0,
            origin,
          })
        ),
        pagination: { page, pageSize, hasMore },
      },
      200
    );
  });
}
