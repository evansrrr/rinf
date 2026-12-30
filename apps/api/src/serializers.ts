import type { Post } from "@rinf/core";
import type { PublicUser } from "@rinf/plugin-auth";
import type { Comment } from "@rinf/plugin-comments";
import type { PostEngagement } from "@rinf/plugin-engagement";
import type { Notification } from "@rinf/plugin-notifications";
import { contentToHtml, toExcerpt } from "./lib/html";
import { absoluteUrl } from "./lib/origins";

export interface Viewer {
  user: PublicUser | null;
  permissions: string[];
}

export function toIso(timestamp: number): string {
  return new Date(timestamp).toISOString();
}

export function serializeUserSummary(user: PublicUser | null | undefined, origin: string) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl ? absoluteUrl(user.avatarUrl, origin) : null,
  };
}

export interface PostViewContext {
  author: PublicUser | null;
  engagement: PostEngagement;
  commentCount: number;
  viewer: Viewer;
  allowAnonymousComments: boolean;
  markdownEnabled: boolean;
  origin: string;
}

export function postCapabilities(
  post: Post,
  viewer: Viewer,
  allowAnonymousComments: boolean
): {
  canEdit: boolean;
  canDelete: boolean;
  canComment: boolean;
  canReport: boolean;
  canAppeal: boolean;
} {
  const user = viewer.user;
  const isAuthor = Boolean(user && post.author_id === user.id);
  const canEdit = Boolean(
    user && (isAuthor || viewer.permissions.includes("post:edit:any"))
  );
  const canDelete = Boolean(
    user && (isAuthor || viewer.permissions.includes("post:delete:any"))
  );
  return {
    canEdit,
    canDelete,
    canComment: post.status === "published" && (Boolean(user) || allowAnonymousComments),
    canReport: post.status === "published" && Boolean(user),
    canAppeal: isAuthor && post.status === "hidden",
  };
}

export function serializePostSummary(
  post: Post,
  ctx: Pick<PostViewContext, "author" | "engagement" | "commentCount" | "origin">
) {
  return {
    id: post.id,
    title: post.title,
    excerpt: toExcerpt(post.content),
    status: post.status,
    author: serializeUserSummary(ctx.author, ctx.origin),
    createdAt: toIso(post.created_at),
    updatedAt: toIso(post.updated_at),
    likeCount: ctx.engagement.likeCount,
    commentCount: ctx.commentCount,
    liked: ctx.engagement.liked,
    bookmarked: ctx.engagement.bookmarked,
    subscribed: ctx.engagement.subscribed,
  };
}

export function serializeModerationPost(
  post: Post,
  author: PublicUser | null,
  markdownEnabled: boolean,
  origin: string
) {
  return {
    id: post.id,
    title: post.title,
    content: post.content,
    contentHtml: contentToHtml(post.content, markdownEnabled),
    status: post.status,
    author: serializeUserSummary(author, origin),
    createdAt: toIso(post.created_at),
    updatedAt: toIso(post.updated_at),
  };
}

export function serializePostDetail(post: Post, ctx: PostViewContext) {
  return {
    id: post.id,
    title: post.title,
    content: post.content,
    contentHtml: contentToHtml(post.content, ctx.markdownEnabled),
    excerpt: toExcerpt(post.content),
    status: post.status,
    author: serializeUserSummary(ctx.author, ctx.origin),
    createdAt: toIso(post.created_at),
    updatedAt: toIso(post.updated_at),
    commentCount: ctx.commentCount,
    engagement: {
      likeCount: ctx.engagement.likeCount,
      liked: ctx.engagement.liked,
      bookmarked: ctx.engagement.bookmarked,
      subscribed: ctx.engagement.subscribed,
    },
    capabilities: postCapabilities(post, ctx.viewer, ctx.allowAnonymousComments),
  };
}

export interface CommentViewContext {
  post: Post;
  author: PublicUser | null;
  viewer: Viewer;
  markdownEnabled: boolean;
  origin: string;
}

export function serializeComment(comment: Comment, ctx: CommentViewContext) {
  const user = ctx.viewer.user;
  const isOwnComment = Boolean(user && comment.author_id === user.id);
  const isPostAuthor = Boolean(user && ctx.post.author_id === user.id);
  return {
    id: comment.id,
    postId: comment.post_id,
    parentId: comment.parent_id,
    content: comment.content,
    contentHtml: contentToHtml(comment.content, ctx.markdownEnabled),
    author: serializeUserSummary(ctx.author, ctx.origin),
    status: comment.status,
    createdAt: toIso(comment.created_at),
    updatedAt: toIso(comment.updated_at),
    capabilities: {
      canEdit: Boolean(
        user && (isOwnComment || ctx.viewer.permissions.includes("comment:edit:any"))
      ),
      canDelete: Boolean(
        user &&
          (isOwnComment ||
            isPostAuthor ||
            ctx.viewer.permissions.includes("comment:delete:any"))
      ),
    },
  };
}

export function serializeNotification(
  notification: Notification,
  actor: PublicUser | null,
  post: { id: string; title: string } | null,
  origin: string
) {
  return {
    id: notification.id,
    type: notification.type,
    read: notification.read === 1,
    createdAt: toIso(notification.created_at),
    actor: serializeUserSummary(actor, origin),
    postId: notification.post_id,
    post,
    commentId: notification.comment_id,
  };
}
