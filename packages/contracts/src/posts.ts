import { z } from "@hono/zod-openapi";
import {
  idParamSchema,
  isoDateTimeSchema,
  paginatedSchema,
  paginationQuerySchema,
  userSummarySchema,
} from "./common";

export const postStatusSchema = z
  .enum(["published", "pending", "hidden"])
  .openapi("PostStatus", {
    description:
      "published is publicly visible; pending awaits pre-publication review; hidden is removed (visible only to its author and moderators).",
  });

export const postEngagementSchema = z
  .object({
    likeCount: z.number().int().min(0),
    liked: z.boolean().openapi({ description: "Viewer has liked this post." }),
    bookmarked: z.boolean().openapi({ description: "Viewer has bookmarked this post." }),
    subscribed: z.boolean().openapi({ description: "Viewer is subscribed to comments on this post." }),
  })
  .openapi("PostEngagement");

export const postSummarySchema = z
  .object({
    id: z.string(),
    title: z.string(),
    excerpt: z.string().openapi({ description: "Plain-text excerpt of the content." }),
    status: postStatusSchema,
    author: userSummarySchema.nullable().openapi({
      description: "Author summary, or null for anonymous posts.",
    }),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
    likeCount: z.number().int().min(0),
    commentCount: z.number().int().min(0),
    liked: z.boolean(),
    bookmarked: z.boolean(),
    subscribed: z.boolean(),
  })
  .openapi("PostSummary");

export const postCapabilitiesSchema = z
  .object({
    canEdit: z.boolean(),
    canDelete: z.boolean(),
    canComment: z.boolean().openapi({
      description:
        "True when the post is published and the caller may comment (signed in, or anonymous comments allowed).",
    }),
    canReport: z.boolean().openapi({ description: "True when the post is published and the caller is signed in." }),
    canAppeal: z.boolean().openapi({
      description: "True when the caller is the author and the post is hidden (removed).",
    }),
  })
  .openapi("PostCapabilities");

export const postDetailSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    content: z.string().openapi({ description: "Raw Markdown/plain-text source authored by the user." }),
    contentHtml: z
      .string()
      .openapi({ description: "Sanitized server-rendered HTML (Markdown when enabled, escaped text otherwise)." }),
    excerpt: z.string(),
    status: postStatusSchema,
    author: userSummarySchema.nullable(),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
    commentCount: z.number().int().min(0),
    engagement: postEngagementSchema,
    capabilities: postCapabilitiesSchema,
  })
  .openapi("PostDetail");

export const postListResponseSchema = paginatedSchema(postSummarySchema, "PostListResponse");

export const createPostRequestSchema = z
  .object({
    title: z.string().max(200).openapi({ description: "Post title (trimmed, 1-200 chars)." }),
    content: z.string().max(50_000).openapi({ description: "Post body (trimmed, Markdown or plain text)." }),
  })
  .openapi("CreatePostRequest");

export const updatePostRequestSchema = z
  .object({
    title: z.string().max(200).optional(),
    content: z.string().max(50_000).optional(),
  })
  .openapi("UpdatePostRequest");

export const commentStatusSchema = z
  .enum(["published", "hidden", "deleted"])
  .openapi("CommentStatus");

export const commentCapabilitiesSchema = z
  .object({
    canEdit: z.boolean(),
    canDelete: z.boolean(),
  })
  .openapi("CommentCapabilities");

export const commentSchema = z
  .object({
    id: z.string(),
    postId: z.string(),
    parentId: z.string().nullable().openapi({
      description: "Parent comment id for a direct reply, or null for a top-level comment.",
    }),
    content: z.string(),
    contentHtml: z.string(),
    author: userSummarySchema.nullable().openapi({
      description: "Author summary, or null for an anonymous comment or deleted account.",
    }),
    status: commentStatusSchema,
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
    capabilities: commentCapabilitiesSchema,
  })
  .openapi("Comment");

export const commentListResponseSchema = z
  .object({ items: z.array(commentSchema) })
  .openapi("CommentListResponse");

export const createCommentRequestSchema = z
  .object({
    content: z.string().max(10_000).openapi({ description: "Comment body (trimmed, non-empty)." }),
    parentId: z.string().nullable().optional().openapi({
      description:
        "Parent comment id for a one-level reply. Must be a published comment on the same post and must itself be top-level.",
    }),
  })
  .openapi("CreateCommentRequest");

export const updateCommentRequestSchema = z
  .object({
    content: z.string().max(10_000).openapi({ description: "New comment body (trimmed, non-empty)." }),
  })
  .openapi("UpdateCommentRequest");

export const searchQuerySchema = z.object({
  q: z.string().max(200).optional().openapi({ description: "Search query matched against title and content." }),
  all: z
    .enum(["true", "false"])
    .optional()
    .openapi({
      description:
        "Search all history instead of the last 365 days. Pass `true` to include older posts. Defaults to recent only.",
    }),
  page: paginationQuerySchema.shape.page,
  pageSize: paginationQuerySchema.shape.pageSize,
});

export const listPostsQuerySchema = z.object({
  page: paginationQuerySchema.shape.page,
  pageSize: paginationQuerySchema.shape.pageSize,
});

export const postIdParamSchema = idParamSchema;
export const commentIdParamSchema = idParamSchema;
