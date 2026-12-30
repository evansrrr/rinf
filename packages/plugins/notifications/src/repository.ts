import type { D1DatabaseLike } from "@rinf/core";
import type { NewNotification, Notification } from "./types";

export class NotificationRepository {
  constructor(private db: D1DatabaseLike) {}

  async create(input: NewNotification): Promise<void> {
    await this.statement(input).run();
  }

  /**
   * Inserts several notifications in one round trip. Fan-out (post author +
   * parent-comment author + every subscriber) is the hot path here, so it is
   * batched rather than issued one INSERT per recipient.
   */
  async createMany(inputs: NewNotification[]): Promise<void> {
    if (inputs.length === 0) return;
    if (inputs.length === 1 || !this.db.batch) {
      for (const input of inputs) await this.statement(input).run();
      return;
    }
    await this.db.batch(inputs.map((input) => this.statement(input)));
  }

  private statement(input: NewNotification) {
    return this.db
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
      );
  }

  /** A user's notifications, newest first. */
  async listByUser(userId: string, limit = 30, offset = 0): Promise<Notification[]> {
    const result = await this.db
      .prepare(
        "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?"
      )
      .bind(userId, limit, offset)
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
