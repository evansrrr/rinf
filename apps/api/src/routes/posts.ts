import { createRoute } from "@hono/zod-openapi";
import {
  consumeWriteBudget,
  PostRepository,
  writeLimitSubject,
  type Post,
} from "@rinf/core";
import {
  createPostRequestSchema,
  listPostsQuerySchema,
  okResponseSchema,
  postDetailSchema,
  postIdParamSchema,
  postListResponseSchema,
  updatePostRequestSchema,
} from "@rinf/contracts";
import { clientIp } from "@rinf/plugin-auth";
import { forbidden, invalidField, notFound, rateLimited, unauthorized } from "../errors";
import { requireUser, type ApiContext } from "../guards";
import { apiPath, errorJson, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import {
  serializePostDetail,
  serializePostSummary,
  type Viewer,
} from "../serializers";
import {
  authSettings,
  commentCounts,
  commentSettings,
  engagementForPosts,
  markdownSettings,
  moderationSettings,
  postAuthors,
} from "../services";

const EMPTY_ENGAGEMENT = {
  likeCount: 0,
  liked: false,
  bookmarked: false,
  subscribed: false,
} as const;

function viewerFromContext(c: ApiContext): Viewer {
  return { user: c.get("user"), permissions: c.get("permissions") };
}

async function detailForPost(c: ApiContext, post: Post) {
  const db = c.get("db");
  const viewer = viewerFromContext(c);
  const [engagement, counts, markdown, comments, authors] = await Promise.all([
    engagementForPosts(db, [post.id], viewer.user?.id ?? null),
    commentCounts(db, [post.id]),
    markdownSettings(db),
    commentSettings(db),
    postAuthors(db, [post]),
  ]);
  const author = post.author_id ? authors.get(post.author_id) ?? null : null;

  return serializePostDetail(post, {
    author,
    engagement: engagement.get(post.id) ?? { ...EMPTY_ENGAGEMENT },
    commentCount: counts.get(post.id) ?? 0,
    viewer,
    allowAnonymousComments: comments.allowAnonymous,
    markdownEnabled: markdown.enabled,
    origin: c.get("publicOrigin"),
  });
}

const listRoute = createRoute({
  method: "get",
  path: apiPath("/posts"),
  tags: ["Posts"],
  summary: "List published posts",
  description:
    "Public feed of published posts, newest first, paginated. Draft (pending) and removed (hidden) posts are never listed here.",
  request: { query: listPostsQuerySchema },
  responses: {
    200: jsonResponse("Paginated posts.", postListResponseSchema),
    ...standardErrors(),
  },
});

const createRouteDef = createRoute({
  method: "post",
  path: apiPath("/posts"),
  tags: ["Posts"],
  summary: "Create a post",
  description:
    "Creates a post. Signed-out callers may post only when `capabilities.auth.anonymousPosting` is true; signed-in callers need `post:create`. Subject to the write budget (5 posts per 10 minutes per account/IP). When `capabilities.moderation.prePublishReview` is true the post starts as `pending` and is not public until a moderator approves it.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: createPostRequestSchema } },
    },
  },
  responses: {
    201: jsonResponse("Created post.", postDetailSchema),
    ...standardErrors(),
    429: errorJson("Write budget exhausted (see Retry-After)."),
  },
});

const getRoute = createRoute({
  method: "get",
  path: apiPath("/posts/{id}"),
  tags: ["Posts"],
  summary: "Get a post with comments capabilities",
  description:
    "Returns a post, its rendered `contentHtml`, engagement counters, viewer state, and capability flags. Non-published posts return 404 unless the caller is the author or holds `post:moderate`.",
  request: { params: postIdParamSchema },
  responses: {
    200: jsonResponse("Post detail.", postDetailSchema),
    ...standardErrors(),
  },
});

const updateRoute = createRoute({
  method: "patch",
  path: apiPath("/posts/{id}"),
  tags: ["Posts"],
  summary: "Edit a post",
  description:
    "Partial update of `title` and/or `content`. Allowed for the author or a holder of `post:edit:any`. When pre-publication review is enabled, an author's edit sends the post back to `pending`; moderators editing on the author's behalf keep the current status.",
  request: {
    params: postIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: updatePostRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Updated post.", postDetailSchema),
    ...standardErrors(),
  },
});

const deleteRoute = createRoute({
  method: "delete",
  path: apiPath("/posts/{id}"),
  tags: ["Posts"],
  summary: "Delete a post",
  description:
    "Soft-deletes the post by setting its status to `hidden` (kept for moderation audit). Allowed for the author or a holder of `post:delete:any`. Idempotent.",
  request: { params: postIdParamSchema },
  responses: {
    200: jsonResponse("Post deleted.", okResponseSchema),
    ...standardErrors(),
  },
});

export function registerPostRoutes(api: ApiApp): void {
  api.openapi(listRoute, async (c) => {
    const db = c.get("db");
    const { page, pageSize } = c.req.valid("query");
    const rows = await new PostRepository(db).list(pageSize + 1, (page - 1) * pageSize);
    const hasMore = rows.length > pageSize;
    const posts = hasMore ? rows.slice(0, pageSize) : rows;
    const postIds = posts.map((post) => post.id);
    const viewer = viewerFromContext(c);
    const [authors, engagement, counts] = await Promise.all([
      postAuthors(db, posts),
      engagementForPosts(db, postIds, viewer.user?.id ?? null),
      commentCounts(db, postIds),
    ]);
    const origin = c.get("publicOrigin");

    return c.json(
      {
        items: posts.map((post) =>
          serializePostSummary(post, {
            author: post.author_id ? authors.get(post.author_id) ?? null : null,
            engagement: engagement.get(post.id) ?? { ...EMPTY_ENGAGEMENT },
            commentCount: counts.get(post.id) ?? 0,
            origin,
          })
        ),
        pagination: { page, pageSize, hasMore },
      },
      200
    );
  });

  api.openapi(createRouteDef, async (c) => {
    const db = c.get("db");
    const user = c.get("user");
    const settings = await authSettings(db);

    if (!user && !settings.anonymousPosting) {
      throw unauthorized("Sign in to create posts.");
    }
    if (user && !c.get("permissions").includes("post:create")) {
      throw forbidden("You do not have permission to create posts.");
    }

    const body = c.req.valid("json");
    const title = body.title.trim();
    const content = body.content.trim();
    if (!title) throw invalidField("title", "Title is required.");
    if (!content) throw invalidField("content", "Content is required.");

    const limit = await consumeWriteBudget(
      db,
      "post.create",
      writeLimitSubject(user?.id ?? null, clientIp(c.req.raw))
    );
    if (!limit.allowed) {
      throw rateLimited(
        limit.retryAfterSeconds,
        "You are posting too quickly. Please wait a few minutes and try again."
      );
    }

    const moderation = await moderationSettings(db);
    // Review queues are moderator-only; in an auth-disabled deployment nobody
    // could ever approve a pending post, so always publish.
    const needsReview = c.get("authEnabled") && moderation.prePublishReview;
    const post = await new PostRepository(db).create({
      title,
      content,
      authorId: user?.id ?? null,
      status: needsReview ? "pending" : "published",
    });

    return c.json(await detailForPost(c, post), 201);
  });

  api.openapi(getRoute, async (c) => {
    const db = c.get("db");
    const post = await new PostRepository(db).get(c.req.valid("param").id);
    if (!post) throw notFound("Post not found.");

    if (post.status !== "published") {
      const user = c.get("user");
      const isAuthor = Boolean(user && user.id === post.author_id);
      const canModerate = c.get("permissions").includes("post:moderate");
      if (!isAuthor && !canModerate) throw notFound("Post not found.");
    }

    return c.json(await detailForPost(c, post), 200);
  });

  api.openapi(updateRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const post = await new PostRepository(db).get(c.req.valid("param").id);
    if (!post) throw notFound("Post not found.");

    const canEditAny = c.get("permissions").includes("post:edit:any");
    const isAuthor = post.author_id === user.id;
    if (!canEditAny && !isAuthor) {
      throw forbidden("You do not have permission to edit this post.");
    }

    const body = c.req.valid("json");
    let title = post.title;
    let content = post.content;
    if (body.title !== undefined) {
      title = body.title.trim();
      if (!title) throw invalidField("title", "Title cannot be empty.");
    }
    if (body.content !== undefined) {
      content = body.content.trim();
      if (!content) throw invalidField("content", "Content cannot be empty.");
    }

    const moderation = await moderationSettings(db);
    const reSubmit = moderation.prePublishReview && isAuthor;
    const updated = await new PostRepository(db).update(post.id, {
      title,
      content,
      ...(reSubmit ? { status: "pending" as const } : {}),
    });
    if (!updated) throw notFound("Post not found.");

    return c.json(await detailForPost(c, updated), 200);
  });

  api.openapi(deleteRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const post = await new PostRepository(db).get(c.req.valid("param").id);
    if (!post) throw notFound("Post not found.");

    const canDeleteAny = c.get("permissions").includes("post:delete:any");
    if (!canDeleteAny && post.author_id !== user.id) {
      throw forbidden("You do not have permission to delete this post.");
    }

    await new PostRepository(db).softDelete(post.id);
    return c.json({ ok: true as const }, 200);
  });
}
