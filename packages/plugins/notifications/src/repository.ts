import type { D1DatabaseLike } from "@rinf/core";
import type { NewNotification, Notification } from "./types";

export class NotificationRepository {
  constructor(private db: D1DatabaseLike) {}

  async create(input: NewNotification): Promise<void> {
    await this.db
      .prepare(
        "INSERT INTO notifications (id, user_id, actor_id, type, post_id, comment_id, read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)"
      )
      .bind(
        crypto.randomUUID(),
        input.userId,
        input.actorId ?? null,
        input.type,
        input.postId ?? null,
        input.commentId ?? null,
        Date.now()
      )
      .run();
  }

  /** A user's notifications, newest first. */
  async listByUser(userId: string, limit = 30): Promise<Notification[]> {
    const result = await this.db
      .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?")
      .bind(userId, limit)
      .all<Notification>();
    return result.results;
  }

  async countUnread(userId: string): Promise<number> {
    const row = await this.db
      .prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0")
      .bind(userId)
      .first<{ n: number }>();
    return row?.n ?? 0;
  }

  async markAllRead(userId: string): Promise<void> {
    await this.db
      .prepare("UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0")
      .bind(userId)
      .run();
  }
}
