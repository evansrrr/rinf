import type { D1DatabaseLike } from "@rinf/core";
import type { PostBookmark, PostLike, PostSubscription } from "./types";

/**
 * Data access for likes, bookmarks, and subscriptions. The three relations
 * share the same shape, so the reads and the idempotent toggle are generic
 * over the (compile-time, non-user-controlled) table name while the public
 * API stays typed per feature.
 */
export class EngagementRepository {
  constructor(private db: D1DatabaseLike) {}

  // ---- public aggregates & viewer state ----

  async likeCounts(postIds: string[]): Promise<Map<string, number>> {
    if (postIds.length === 0) return new Map();
    const placeholders = postIds.map(() => "?").join(", ");
    const rows = await this.db
      .prepare(
        `SELECT post_id, COUNT(*) AS n FROM post_likes WHERE post_id IN (${placeholders}) GROUP BY post_id`
      )
      .bind(...postIds)
      .all<{ post_id: string; n: number }>();
    return new Map(rows.results.map((row) => [row.post_id, row.n]));
  }

  async likedPostIds(userId: string, postIds: string[]): Promise<Set<string>> {
    return this.idsFor("post_likes", userId, postIds);
  }

  async bookmarkedPostIds(userId: string, postIds: string[]): Promise<Set<string>> {
    return this.idsFor("post_bookmarks", userId, postIds);
  }

  async subscribedPostIds(userId: string, postIds: string[]): Promise<Set<string>> {
    return this.idsFor("post_subscriptions", userId, postIds);
  }

  // ---- toggles (return the post-toggle active state) ----

  async toggleLike(postId: string, userId: string): Promise<boolean> {
    return this.toggle("post_likes", postId, userId);
  }

  async toggleBookmark(postId: string, userId: string): Promise<boolean> {
    return this.toggle("post_bookmarks", postId, userId);
  }

  async toggleSubscription(postId: string, userId: string): Promise<boolean> {
    return this.toggle("post_subscriptions", postId, userId);
  }

  // ---- personal lists (newest first) ----

  async listBookmarks(userId: string): Promise<PostBookmark[]> {
    const result = await this.db
      .prepare("SELECT * FROM post_bookmarks WHERE user_id = ? ORDER BY created_at DESC")
      .bind(userId)
      .all<PostBookmark>();
    return result.results;
  }

  async listSubscriptions(userId: string): Promise<PostSubscription[]> {
    const result = await this.db
      .prepare("SELECT * FROM post_subscriptions WHERE user_id = ? ORDER BY created_at DESC")
      .bind(userId)
      .all<PostSubscription>();
    return result.results;
  }

  async listLikes(userId: string): Promise<PostLike[]> {
    const result = await this.db
      .prepare("SELECT * FROM post_likes WHERE user_id = ? ORDER BY created_at DESC")
      .bind(userId)
      .all<PostLike>();
    return result.results;
  }

  /** User ids subscribed to a post (used to fan out subscription notifications). */
  async listSubscriberIds(postId: string): Promise<string[]> {
    const rows = await this.db
      .prepare("SELECT user_id FROM post_subscriptions WHERE post_id = ?")
      .bind(postId)
      .all<{ user_id: string }>();
    return rows.results.map((row) => row.user_id);
  }

  // ---- internal helpers ----

  private async idsFor(table: string, userId: string, postIds: string[]): Promise<Set<string>> {
    if (postIds.length === 0) return new Set();
    const placeholders = postIds.map(() => "?").join(", ");
    const rows = await this.db
      .prepare(
        `SELECT post_id FROM ${table} WHERE user_id = ? AND post_id IN (${placeholders})`
      )
      .bind(userId, ...postIds)
      .all<{ post_id: string }>();
    return new Set(rows.results.map((row) => row.post_id));
  }

  /** Adds the relation if absent, removes it if present. Returns the new state. */
  private async toggle(table: string, postId: string, userId: string): Promise<boolean> {
    const existing = await this.db
      .prepare(`SELECT 1 AS x FROM ${table} WHERE post_id = ? AND user_id = ?`)
      .bind(postId, userId)
      .first();
    if (existing) {
      await this.db
        .prepare(`DELETE FROM ${table} WHERE post_id = ? AND user_id = ?`)
        .bind(postId, userId)
        .run();
      return false;
    }
    await this.db
      .prepare(`INSERT INTO ${table} (post_id, user_id, created_at) VALUES (?, ?, ?)`)
      .bind(postId, userId, Date.now())
      .run();
    return true;
  }
}
