/**
 * In-app notification kinds. Each maps to a user-facing sentence on the
 * notifications page (e.g. "X replied to your comment").
 */
export type NotificationType = "comment" | "reply" | "like" | "subscription";

export interface Notification {
  id: string;
  /** The recipient. */
  user_id: string;
  /** The user who triggered it (null for system/anonymous actors). */
  actor_id: string | null;
  type: NotificationType;
  post_id: string | null;
  comment_id: string | null;
  /** 0 = unread, 1 = read. */
  read: number;
  created_at: number;
}

export interface NewNotification {
  userId: string;
  actorId?: string | null;
  type: NotificationType;
  postId?: string | null;
  commentId?: string | null;
}
