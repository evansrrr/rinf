import { createRoute } from "@hono/zod-openapi";
import { PostRepository, type Post } from "@rinf/core";
import {
  appealSchema,
  createAppealRequestSchema,
  createReportRequestSchema,
  idParamSchema,
  moderationAppealListSchema,
  moderationPostListSchema,
  moderationPostSchema,
  moderationReportListSchema,
  okResponseSchema,
  reportSchema,
} from "@rinf/contracts";
import {
  approvePost,
  createAppeal,
  createReport,
  dismissReport,
  getAppeal,
  getReport,
  listPendingAppeals,
  listPendingPosts,
  listPendingReports,
  rejectAppeal,
  rejectPost,
  resolveAppeal,
  resolveReport,
  type Appeal,
  type Report,
} from "@rinf/plugin-admin";
import { CommentRepository } from "@rinf/plugin-comments";
import { conflict, forbidden, invalidField, notFound } from "../errors";
import { requireModerator, requireUser, type ApiContext } from "../guards";
import { apiPath, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { serializeModerationPost, serializeUserSummary, toIso } from "../serializers";
import {
  markdownSettings,
  notifyAppealDecision,
  notifyModerationDecision,
  notifyPostRemoved,
  postAuthors,
  usersById,
} from "../services";

function serializeReport(report: Report) {
  return {
    id: report.id,
    targetType: report.target_type,
    targetId: report.target_id,
    reporterId: report.reporter_id,
    reason: report.reason,
    status: report.status,
    createdAt: toIso(report.created_at),
  };
}

function serializeAppeal(appeal: Appeal) {
  return {
    id: appeal.id,
    targetType: "post" as const,
    targetId: appeal.target_id,
    userId: appeal.user_id,
    reason: appeal.reason,
    status: appeal.status,
    createdAt: toIso(appeal.created_at),
  };
}

async function moderationPostPayload(c: ApiContext, post: Post) {
  const db = c.get("db");
  const [authors, markdown] = await Promise.all([
    postAuthors(db, [post]),
    markdownSettings(db),
  ]);
  const author = post.author_id ? authors.get(post.author_id) ?? null : null;
  return serializeModerationPost(
    post,
    author,
    markdown.enabled,
    c.get("publicOrigin")
  );
}

const createReportRoute = createRoute({
  method: "post",
  path: apiPath("/reports"),
  tags: ["Moderation"],
  summary: "Report a post or comment",
  description:
    "Files a report for moderator review. Requires a signed-in user; the target post or comment must exist. Reported content stays visible until a moderator resolves or dismisses the report.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: createReportRequestSchema } },
    },
  },
  responses: {
    201: jsonResponse("Report created.", reportSchema),
    ...standardErrors(),
  },
});

const createAppealRoute = createRoute({
  method: "post",
  path: apiPath("/appeals"),
  tags: ["Moderation"],
  summary: "Appeal a removed post",
  description:
    "Submits an appeal for a post in the `hidden` (removed) state. Only the post's author may appeal; otherwise 403. Posts that are published or still pending cannot be appealed.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: createAppealRequestSchema } },
    },
  },
  responses: {
    201: jsonResponse("Appeal created.", appealSchema),
    ...standardErrors(),
  },
});

const pendingPostsRoute = createRoute({
  method: "get",
  path: apiPath("/moderation/posts"),
  tags: ["Moderation"],
  summary: "List posts awaiting review",
  description:
    "Moderator endpoint. Returns `pending` posts in submission order (oldest first). Requires `post:moderate` (or super admin).",
  responses: {
    200: jsonResponse("Posts awaiting review.", moderationPostListSchema),
    ...standardErrors(),
  },
});

const approvePostRoute = createRoute({
  method: "post",
  path: apiPath("/moderation/posts/{id}/approve"),
  tags: ["Moderation"],
  summary: "Approve a post",
  description:
    "Moderator endpoint. Publishes the post and notifies its author (`post_approved`).",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Approved post.", moderationPostSchema),
    ...standardErrors(),
  },
});

const rejectPostRoute = createRoute({
  method: "post",
  path: apiPath("/moderation/posts/{id}/reject"),
  tags: ["Moderation"],
  summary: "Reject a post",
  description:
    "Moderator endpoint. Hides the post and notifies its author (`post_rejected`). The author may then appeal.",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Rejected post.", moderationPostSchema),
    ...standardErrors(),
  },
});

const pendingReportsRoute = createRoute({
  method: "get",
  path: apiPath("/moderation/reports"),
  tags: ["Moderation"],
  summary: "List pending reports",
  description:
    "Moderator endpoint. Pending reports oldest first, enriched with the reporter summary and a target preview (`title`: post title or 140-character comment snippet, `postId` for linking).",
  responses: {
    200: jsonResponse("Pending reports.", moderationReportListSchema),
    ...standardErrors(),
  },
});

const resolveReportRoute = createRoute({
  method: "post",
  path: apiPath("/moderation/reports/{id}/resolve"),
  tags: ["Moderation"],
  summary: "Resolve a report by removing the content",
  description:
    "Moderator endpoint. Soft-deletes a reported post (and sends `post_removed` to its author) or hard-deletes a reported comment, then marks the report `resolved`.",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Report resolved.", okResponseSchema),
    ...standardErrors(),
  },
});

const dismissReportRoute = createRoute({
  method: "post",
  path: apiPath("/moderation/reports/{id}/dismiss"),
  tags: ["Moderation"],
  summary: "Dismiss a report",
  description: "Moderator endpoint. Marks the report `dismissed` and leaves the content untouched.",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Report dismissed.", okResponseSchema),
    ...standardErrors(),
  },
});

const pendingAppealsRoute = createRoute({
  method: "get",
  path: apiPath("/moderation/appeals"),
  tags: ["Moderation"],
  summary: "List pending appeals",
  description:
    "Moderator endpoint. Pending appeals oldest first, enriched with the appellant summary and the appealed post's title (`(deleted post)` if it no longer exists).",
  responses: {
    200: jsonResponse("Pending appeals.", moderationAppealListSchema),
    ...standardErrors(),
  },
});

const approveAppealRoute = createRoute({
  method: "post",
  path: apiPath("/moderation/appeals/{id}/approve"),
  tags: ["Moderation"],
  summary: "Approve an appeal",
  description:
    "Moderator endpoint. Restores the appealed post to `published`, marks the appeal `resolved`, and notifies the author (`appeal_approved`).",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Appeal approved.", okResponseSchema),
    ...standardErrors(),
  },
});

const rejectAppealRoute = createRoute({
  method: "post",
  path: apiPath("/moderation/appeals/{id}/reject"),
  tags: ["Moderation"],
  summary: "Reject an appeal",
  description:
    "Moderator endpoint. Marks the appeal `rejected`, leaves the post hidden, and notifies the author (`appeal_rejected`).",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Appeal rejected.", okResponseSchema),
    ...standardErrors(),
  },
});

export function registerModerationRoutes(api: ApiApp): void {
  api.openapi(createReportRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const body = c.req.valid("json");
    const reason = body.reason.trim();
    if (!reason) throw invalidField("reason", "Please provide a reason for the report.");

    if (body.targetType === "post") {
      const post = await new PostRepository(db).get(body.targetId);
      if (!post) throw notFound("Post not found.");
    } else {
      const comment = await new CommentRepository(db).findById(body.targetId);
      if (!comment) throw notFound("Comment not found.");
    }

    const report = await createReport(db, {
      targetType: body.targetType,
      targetId: body.targetId,
      reporterId: user.id,
      reason,
    });
    return c.json(serializeReport(report), 201);
  });

  api.openapi(createAppealRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const body = c.req.valid("json");
    const reason = body.reason.trim();
    if (!reason) throw invalidField("reason", "Please provide a reason for your appeal.");

    const post = await new PostRepository(db).get(body.targetId);
    if (!post) throw notFound("Post not found.");
    if (post.author_id !== user.id || post.status !== "hidden") {
      throw forbidden("Only the author of a removed post can appeal it.");
    }

    const appeal = await createAppeal(db, {
      targetType: "post",
      targetId: post.id,
      userId: user.id,
      reason,
    });
    return c.json(serializeAppeal(appeal), 201);
  });

  api.openapi(pendingPostsRoute, async (c) => {
    requireModerator(c);
    const posts = await listPendingPosts(c.get("db"));
    const items = await Promise.all(posts.map((post) => moderationPostPayload(c, post)));
    return c.json({ items }, 200);
  });

  api.openapi(approvePostRoute, async (c) => {
    requireModerator(c);
    const db = c.get("db");
    const id = c.req.valid("param").id;
    const before = await new PostRepository(db).get(id);
    if (!before) throw notFound("Post not found.");
    if (before.status !== "pending") throw conflict("Post is no longer pending review.");
    if (!(await approvePost(db, id))) throw conflict("Post is no longer pending review.");
    await notifyModerationDecision(db, {
      postId: id,
      postAuthorId: before.author_id ?? null,
      decision: "approved",
    });
    const post = await new PostRepository(db).get(id);
    if (!post) throw notFound("Post not found.");
    return c.json(await moderationPostPayload(c, post), 200);
  });

  api.openapi(rejectPostRoute, async (c) => {
    requireModerator(c);
    const db = c.get("db");
    const id = c.req.valid("param").id;
    const before = await new PostRepository(db).get(id);
    if (!before) throw notFound("Post not found.");
    if (before.status !== "pending") throw conflict("Post is no longer pending review.");
    if (!(await rejectPost(db, id))) throw conflict("Post is no longer pending review.");
    await notifyModerationDecision(db, {
      postId: id,
      postAuthorId: before.author_id ?? null,
      decision: "rejected",
    });
    const post = await new PostRepository(db).get(id);
    if (!post) throw notFound("Post not found.");
    return c.json(await moderationPostPayload(c, post), 200);
  });

  api.openapi(pendingReportsRoute, async (c) => {
    requireModerator(c);
    const db = c.get("db");
    const reports = await listPendingReports(db);
    const reporterIds = [
      ...new Set(
        reports
          .map((report) => report.reporter_id)
          .filter((id): id is string => Boolean(id))
      ),
    ];
    const reporters = await usersById(db, reporterIds);
    const origin = c.get("publicOrigin");
    const posts = new PostRepository(db);
    const comments = new CommentRepository(db);

    const items = await Promise.all(
      reports.map(async (report) => {
        const reporter = report.reporter_id
          ? reporters.get(report.reporter_id) ?? null
          : null;
        let target: {
          type: "post" | "comment";
          id: string;
          title: string;
          postId: string | null;
        };
        if (report.target_type === "post") {
          const post = await posts.get(report.target_id);
          target = {
            type: "post",
            id: report.target_id,
            title: post?.title ?? "(deleted post)",
            postId: report.target_id,
          };
        } else {
          const comment = await comments.findById(report.target_id);
          target = {
            type: "comment",
            id: report.target_id,
            title: comment?.content.slice(0, 140) ?? "(deleted comment)",
            postId: comment?.post_id ?? null,
          };
        }
        return {
          ...serializeReport(report),
          reporter: serializeUserSummary(reporter, origin),
          target,
        };
      })
    );
    return c.json({ items }, 200);
  });

  api.openapi(resolveReportRoute, async (c) => {
    requireModerator(c);
    const db = c.get("db");
    const report = await getReport(db, c.req.valid("param").id);
    if (!report) throw notFound("Report not found.");
    if (report.status !== "pending") throw conflict("Report has already been handled.");
    if (!(await resolveReport(db, report.id))) {
      throw conflict("Report has already been handled.");
    }
    if (report.target_type === "post") {
      const post = await new PostRepository(db).get(report.target_id);
      await new PostRepository(db).softDelete(report.target_id);
      await notifyPostRemoved(db, {
        postId: report.target_id,
        postAuthorId: post?.author_id ?? null,
      });
    } else {
      await new CommentRepository(db).delete(report.target_id);
    }
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(dismissReportRoute, async (c) => {
    requireModerator(c);
    const db = c.get("db");
    const report = await getReport(db, c.req.valid("param").id);
    if (!report) throw notFound("Report not found.");
    if (report.status !== "pending") throw conflict("Report has already been handled.");
    if (!(await dismissReport(db, report.id))) {
      throw conflict("Report has already been handled.");
    }
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(pendingAppealsRoute, async (c) => {
    requireModerator(c);
    const db = c.get("db");
    const appeals = await listPendingAppeals(db);
    const users = await usersById(db, [...new Set(appeals.map((appeal) => appeal.user_id))]);
    const origin = c.get("publicOrigin");
    const posts = new PostRepository(db);

    const items = await Promise.all(
      appeals.map(async (appeal) => {
        const user = users.get(appeal.user_id) ?? null;
        const post =
          appeal.target_type === "post" ? await posts.get(appeal.target_id) : null;
        return {
          ...serializeAppeal(appeal),
          user: serializeUserSummary(user, origin),
          post:
            appeal.target_type === "post"
              ? { id: appeal.target_id, title: post?.title ?? "(deleted post)" }
              : null,
        };
      })
    );
    return c.json({ items }, 200);
  });

  api.openapi(approveAppealRoute, async (c) => {
    requireModerator(c);
    const db = c.get("db");
    const appeal = await getAppeal(db, c.req.valid("param").id);
    if (!appeal) throw notFound("Appeal not found.");
    if (appeal.status !== "pending") throw conflict("Appeal has already been decided.");
    if (!(await resolveAppeal(db, appeal.id))) {
      throw conflict("Appeal has already been decided.");
    }
    const post = await new PostRepository(db).get(appeal.target_id);
    if (appeal.target_type === "post") {
      await new PostRepository(db).setStatus(appeal.target_id, "published");
    }
    await notifyAppealDecision(db, {
      postId: appeal.target_id,
      postAuthorId: post?.author_id ?? null,
      decision: "approved",
    });
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(rejectAppealRoute, async (c) => {
    requireModerator(c);
    const db = c.get("db");
    const appeal = await getAppeal(db, c.req.valid("param").id);
    if (!appeal) throw notFound("Appeal not found.");
    if (appeal.status !== "pending") throw conflict("Appeal has already been decided.");
    if (!(await rejectAppeal(db, appeal.id))) {
      throw conflict("Appeal has already been decided.");
    }
    const post = await new PostRepository(db).get(appeal.target_id);
    await notifyAppealDecision(db, {
      postId: appeal.target_id,
      postAuthorId: post?.author_id ?? null,
      decision: "rejected",
    });
    return c.json({ ok: true as const }, 200);
  });
}
