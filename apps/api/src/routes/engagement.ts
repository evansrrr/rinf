import { createRoute } from "@hono/zod-openapi";
import { PostRepository, type Post } from "@rinf/core";
import {
  listPostsQuerySchema,
  postEngagementSchema,
  postIdParamSchema,
  postListResponseSchema,
} from "@rinf/contracts";
import { EngagementRepository } from "@rinf/plugin-engagement";
import { ApiError, notFound } from "../errors";
import { requireUser, type ApiContext } from "../guards";
import { apiPath, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { serializePostSummary } from "../serializers";
import {
  commentCounts,
  engagementForPosts,
  notifyLikeCreated,
  postAuthors,
} from "../services";

async function postOrNotFound(c: ApiContext, id: string): Promise<Post> {
  const post = await new PostRepository(c.get("db")).get(id);
  if (!post || post.status !== "published") throw notFound("Post not found.");
  return post;
}

async function engagementState(c: ApiContext, postId: string, userId: string) {
  const state = await engagementForPosts(c.get("db"), [postId], userId);
  return (
    state.get(postId) ?? { likeCount: 0, liked: false, bookmarked: false, subscribed: false }
  );
}

/** Shared shape for the six idempotent toggle endpoints. */
function toggleRoute(
  method: "put" | "delete",
  path: string,
  operationId: string,
  summary: string,
  description: string
) {
  return createRoute({
    method,
    path: apiPath(path),
    tags: ["Engagement"],
    operationId,
    summary,
    description,
    request: { params: postIdParamSchema },
    responses: {
      200: jsonResponse("Updated engagement state for the post.", postEngagementSchema),
      ...standardErrors(),
    },
  });
}

const putLikeRoute = toggleRoute(
  "put",
  "/posts/{id}/like",
  "likePost",
  "Like a post",
  "Idempotently adds a like for the signed-in user and notifies the author only on the absent-to-present transition. Returns the resulting engagement state."
);
const deleteLikeRoute = toggleRoute(
  "delete",
  "/posts/{id}/like",
  "unlikePost",
  "Remove a like",
  "Idempotently removes the signed-in user's like and returns the resulting engagement state."
);
const putBookmarkRoute = toggleRoute(
  "put",
  "/posts/{id}/bookmark",
  "bookmarkPost",
  "Bookmark a post",
  "Idempotently bookmarks the post for the signed-in user and returns the resulting engagement state."
);
const deleteBookmarkRoute = toggleRoute(
  "delete",
  "/posts/{id}/bookmark",
  "unbookmarkPost",
  "Remove a bookmark",
  "Idempotently removes the signed-in user's bookmark and returns the resulting engagement state."
);
const putSubscriptionRoute = toggleRoute(
  "put",
  "/posts/{id}/subscription",
  "subscribeToPost",
  "Subscribe to a post's comments",
  "Idempotently subscribes the signed-in user to comment notifications for this post. Subscribing to your own post returns 400 `cannot_subscribe_own_post`. Returns the resulting engagement state."
);
const deleteSubscriptionRoute = toggleRoute(
  "delete",
  "/posts/{id}/subscription",
  "unsubscribeFromPost",
  "Unsubscribe from a post's comments",
  "Idempotently removes the signed-in user's subscription and returns the resulting engagement state."
);

const listBookmarksRoute = createRoute({
  method: "get",
  path: apiPath("/me/bookmarks"),
  tags: ["Engagement"],
  summary: "List the viewer's bookmarked posts",
  description:
    "Published posts bookmarked by the signed-in user, newest bookmark first, paginated. Bookmarked posts that are no longer published are omitted.",
  request: { query: listPostsQuerySchema },
  responses: {
    200: jsonResponse("Paginated bookmarked posts.", postListResponseSchema),
    ...standardErrors(),
  },
});

const listSubscriptionsRoute = createRoute({
  method: "get",
  path: apiPath("/me/subscriptions"),
  tags: ["Engagement"],
  summary: "List the viewer's subscribed posts",
  description:
    "Published posts the signed-in user subscribes to, newest subscription first, paginated. Posts that are no longer published are omitted.",
  request: { query: listPostsQuerySchema },
  responses: {
    200: jsonResponse("Paginated subscribed posts.", postListResponseSchema),
    ...standardErrors(),
  },
});

export function registerEngagementRoutes(api: ApiApp): void {
  api.openapi(putLikeRoute, async (c) => {
    const user = requireUser(c);
    const post = await postOrNotFound(c, c.req.valid("param").id);
    const newlyLiked = await new EngagementRepository(c.get("db")).like(post.id, user.id);
    if (newlyLiked) {
      await notifyLikeCreated(c.get("db"), {
        postId: post.id,
        postAuthorId: post.author_id ?? null,
        actorId: user.id,
      });
    }
    return c.json(await engagementState(c, post.id, user.id), 200);
  });

  api.openapi(deleteLikeRoute, async (c) => {
    const user = requireUser(c);
    const post = await postOrNotFound(c, c.req.valid("param").id);
    await new EngagementRepository(c.get("db")).unlike(post.id, user.id);
    return c.json(await engagementState(c, post.id, user.id), 200);
  });

  api.openapi(putBookmarkRoute, async (c) => {
    const user = requireUser(c);
    const post = await postOrNotFound(c, c.req.valid("param").id);
    await new EngagementRepository(c.get("db")).bookmark(post.id, user.id);
    return c.json(await engagementState(c, post.id, user.id), 200);
  });

  api.openapi(deleteBookmarkRoute, async (c) => {
    const user = requireUser(c);
    const post = await postOrNotFound(c, c.req.valid("param").id);
    await new EngagementRepository(c.get("db")).unbookmark(post.id, user.id);
    return c.json(await engagementState(c, post.id, user.id), 200);
  });

  api.openapi(putSubscriptionRoute, async (c) => {
    const user = requireUser(c);
    const post = await postOrNotFound(c, c.req.valid("param").id);
    if (post.author_id === user.id) {
      throw new ApiError(
        400,
        "cannot_subscribe_own_post",
        "You cannot subscribe to your own post."
      );
    }
    await new EngagementRepository(c.get("db")).subscribe(post.id, user.id);
    return c.json(await engagementState(c, post.id, user.id), 200);
  });

  api.openapi(deleteSubscriptionRoute, async (c) => {
    const user = requireUser(c);
    const post = await postOrNotFound(c, c.req.valid("param").id);
    await new EngagementRepository(c.get("db")).unsubscribe(post.id, user.id);
    return c.json(await engagementState(c, post.id, user.id), 200);
  });

  api.openapi(listBookmarksRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const { page, pageSize } = c.req.valid("query");
    const relations = await new EngagementRepository(db).listBookmarks(
      user.id,
      pageSize + 1,
      (page - 1) * pageSize
    );
    const hasMore = relations.length > pageSize;
    const pageRelations = hasMore ? relations.slice(0, pageSize) : relations;
    const posts = await new PostRepository(db).listByIds(
      pageRelations.map((relation) => relation.post_id),
      pageSize
    );
    const byId = new Map(posts.map((post) => [post.id, post]));
    const ordered = pageRelations
      .map((relation) => byId.get(relation.post_id))
      .filter((post): post is Post => Boolean(post));
    const postIds = ordered.map((post) => post.id);
    const [engagement, counts, authors] = await Promise.all([
      engagementForPosts(db, postIds, user.id),
      commentCounts(db, postIds),
      postAuthors(db, ordered),
    ]);
    const origin = c.get("publicOrigin");

    return c.json(
      {
        items: ordered.map((post) =>
          serializePostSummary(post, {
            author: post.author_id ? authors.get(post.author_id) ?? null : null,
            engagement: engagement.get(post.id) ?? {
              likeCount: 0,
              liked: false,
              bookmarked: true,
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

  api.openapi(listSubscriptionsRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const { page, pageSize } = c.req.valid("query");
    const relations = await new EngagementRepository(db).listSubscriptions(
      user.id,
      pageSize + 1,
      (page - 1) * pageSize
    );
    const hasMore = relations.length > pageSize;
    const pageRelations = hasMore ? relations.slice(0, pageSize) : relations;
    const posts = await new PostRepository(db).listByIds(
      pageRelations.map((relation) => relation.post_id),
      pageSize
    );
    const byId = new Map(posts.map((post) => [post.id, post]));
    const ordered = pageRelations
      .map((relation) => byId.get(relation.post_id))
      .filter((post): post is Post => Boolean(post));
    const postIds = ordered.map((post) => post.id);
    const [engagement, counts, authors] = await Promise.all([
      engagementForPosts(db, postIds, user.id),
      commentCounts(db, postIds),
      postAuthors(db, ordered),
    ]);
    const origin = c.get("publicOrigin");

    return c.json(
      {
        items: ordered.map((post) =>
          serializePostSummary(post, {
            author: post.author_id ? authors.get(post.author_id) ?? null : null,
            engagement: engagement.get(post.id) ?? {
              likeCount: 0,
              liked: false,
              bookmarked: false,
              subscribed: true,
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
