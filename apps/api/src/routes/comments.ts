import { createRoute } from "@hono/zod-openapi";
import { consumeWriteBudget, PostRepository, writeLimitSubject } from "@rinf/core";
import {
  commentIdParamSchema,
  commentListResponseSchema,
  commentSchema,
  createCommentRequestSchema,
  okResponseSchema,
  postIdParamSchema,
  updateCommentRequestSchema,
} from "@rinf/contracts";
import { CommentRepository } from "@rinf/plugin-comments";
import { clientIp } from "@rinf/plugin-auth";
import {
  ApiError,
  forbidden,
  invalidField,
  notFound,
  rateLimited,
  unauthorized,
} from "../errors";
import { requireUser, type ApiContext } from "../guards";
import { apiPath, errorJson, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { serializeComment, type Viewer } from "../serializers";
import {
  commentSettings,
  markdownSettings,
  notifyCommentCreated,
  usersById,
} from "../services";

function viewerFromContext(c: ApiContext): Viewer {
  return { user: c.get("user"), permissions: c.get("permissions") };
}

const listRoute = createRoute({
  method: "get",
  path: apiPath("/posts/{id}/comments"),
  tags: ["Comments"],
  summary: "List published comments for a post",
  description:
    "Returns the post's published comments in creation order (oldest first), each with rendered `contentHtml`, author summary, and viewer capabilities. Returns 404 when the post is missing or not published.",
  request: { params: postIdParamSchema },
  responses: {
    200: jsonResponse("Comments for the post.", commentListResponseSchema),
    ...standardErrors(),
  },
});

const createRouteDef = createRoute({
  method: "post",
  path: apiPath("/posts/{id}/comments"),
  tags: ["Comments"],
  summary: "Create a comment or one-level reply",
  description:
    "Adds a comment to a published post. Signed-out callers may comment only when `capabilities.comments.allowAnonymous` is true (it is forced true when accounts are disabled). `parentId` must reference a published top-level comment on the same post. Subject to the write budget (20 comments per 10 minutes per account/IP).",
  request: {
    params: postIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: createCommentRequestSchema } },
    },
  },
  responses: {
    201: jsonResponse("Created comment.", commentSchema),
    ...standardErrors(),
    429: errorJson("Write budget exhausted (see Retry-After)."),
  },
});

const updateRoute = createRoute({
  method: "patch",
  path: apiPath("/comments/{id}"),
  tags: ["Comments"],
  summary: "Edit a comment",
  description:
    "Replaces a comment's content. Allowed for the comment's author or a holder of `comment:edit:any`.",
  request: {
    params: commentIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: updateCommentRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Updated comment.", commentSchema),
    ...standardErrors(),
  },
});

const deleteRoute = createRoute({
  method: "delete",
  path: apiPath("/comments/{id}"),
  tags: ["Comments"],
  summary: "Delete a comment",
  description:
    "Hard-deletes a comment. Allowed for the comment's author, the author of the post, or a holder of `comment:delete:any`.",
  request: { params: commentIdParamSchema },
  responses: {
    200: jsonResponse("Comment deleted.", okResponseSchema),
    ...standardErrors(),
  },
});

export function registerCommentRoutes(api: ApiApp): void {
  api.openapi(listRoute, async (c) => {
    const db = c.get("db");
    const post = await new PostRepository(db).get(c.req.valid("param").id);
    if (!post || post.status !== "published") throw notFound("Post not found.");

    const comments = await new CommentRepository(db).listByPost(post.id);
    const authorIds = comments
      .map((comment) => comment.author_id)
      .filter((id): id is string => Boolean(id));
    const [authors, markdown] = await Promise.all([
      usersById(db, authorIds),
      markdownSettings(db),
    ]);
    const viewer = viewerFromContext(c);
    const origin = c.get("publicOrigin");

    return c.json(
      {
        items: comments.map((comment) =>
          serializeComment(comment, {
            post,
            author: comment.author_id ? authors.get(comment.author_id) ?? null : null,
            viewer,
            markdownEnabled: markdown.enabled,
            origin,
          })
        ),
      },
      200
    );
  });

  api.openapi(createRouteDef, async (c) => {
    const db = c.get("db");
    const post = await new PostRepository(db).get(c.req.valid("param").id);
    if (!post || post.status !== "published") throw notFound("Post not found.");

    const user = c.get("user");
    const settings = await commentSettings(db);
    if (!user && !settings.allowAnonymous) {
      throw unauthorized("Sign in to comment.");
    }
    if (user && !c.get("permissions").includes("comment:create")) {
      throw forbidden("You do not have permission to comment.");
    }

    const body = c.req.valid("json");
    const content = body.content.trim();
    if (!content) throw invalidField("content", "Comment cannot be empty.");
    const parentId = body.parentId?.trim() || null;

    const comments = new CommentRepository(db);
    if (parentId) {
      const parent = await comments.findById(parentId);
      if (!parent || parent.post_id !== post.id || parent.status !== "published") {
        throw notFound("Parent comment not found.");
      }
      if (parent.parent_id) {
        throw new ApiError(400, "invalid_parent", "Replies are limited to one level.");
      }
    }

    const limit = await consumeWriteBudget(
      db,
      "comment.create",
      writeLimitSubject(user?.id ?? null, clientIp(c.req.raw))
    );
    if (!limit.allowed) {
      throw rateLimited(
        limit.retryAfterSeconds,
        "You are commenting too quickly. Please wait a few minutes and try again."
      );
    }

    const comment = await comments.create({
      postId: post.id,
      authorId: user?.id ?? null,
      parentId,
      content,
    });

    if (user) {
      await notifyCommentCreated(db, {
        postId: post.id,
        postAuthorId: post.author_id ?? null,
        commentId: comment.id,
        parentId,
        actorId: user.id,
      });
    }

    const markdown = await markdownSettings(db);
    return c.json(
      serializeComment(comment, {
        post,
        author: user,
        viewer: viewerFromContext(c),
        markdownEnabled: markdown.enabled,
        origin: c.get("publicOrigin"),
      }),
      201
    );
  });

  api.openapi(updateRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const comments = new CommentRepository(db);
    const comment = await comments.findById(c.req.valid("param").id);
    if (!comment) throw notFound("Comment not found.");

    const canEditAny = c.get("permissions").includes("comment:edit:any");
    if (!canEditAny && comment.author_id !== user.id) {
      throw forbidden("You do not have permission to edit this comment.");
    }

    const post = await new PostRepository(db).get(comment.post_id);
    if (!post) throw notFound("Post not found.");

    const content = c.req.valid("json").content.trim();
    if (!content) throw invalidField("content", "Comment cannot be empty.");

    const updated = await comments.update(comment.id, content);
    if (!updated) throw notFound("Comment not found.");

    const [markdown, authors] = await Promise.all([
      markdownSettings(db),
      updated.author_id ? usersById(db, [updated.author_id]) : Promise.resolve(new Map()),
    ]);
    return c.json(
      serializeComment(updated, {
        post,
        author: updated.author_id ? authors.get(updated.author_id) ?? null : null,
        viewer: viewerFromContext(c),
        markdownEnabled: markdown.enabled,
        origin: c.get("publicOrigin"),
      }),
      200
    );
  });

  api.openapi(deleteRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const comments = new CommentRepository(db);
    const comment = await comments.findById(c.req.valid("param").id);
    if (!comment) throw notFound("Comment not found.");

    const post = await new PostRepository(db).get(comment.post_id);
    const canDeleteAny = c.get("permissions").includes("comment:delete:any");
    const isOwnComment = comment.author_id === user.id;
    const isPostAuthor = Boolean(post && post.author_id === user.id);
    if (!canDeleteAny && !isOwnComment && !isPostAuthor) {
      throw forbidden("You do not have permission to delete this comment.");
    }

    await comments.delete(comment.id);
    return c.json({ ok: true as const }, 200);
  });
}
