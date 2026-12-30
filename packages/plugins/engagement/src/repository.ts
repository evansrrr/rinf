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

  // ---- idempotent setters (used by the REST API) ----

  /**
   * Adds a like. Returns true when the row was newly created, so callers only
   * send a "liked your post" notification on the transition from absent to
   * present — repeated PUTs are no-ops.
   */
  async like(postId: string, userId: string): Promise<boolean> {
    return this.add("post_likes", postId, userId);
  }

  async unlike(postId: string, userId: string): Promise<void> {
    await this.remove("post_likes", postId, userId);
  }

  /** Adds a bookmark. Returns true when newly created. */
  async bookmark(postId: string, userId: string): Promise<boolean> {
    return this.add("post_bookmarks", postId, userId);
  }

  async unbookmark(postId: string, userId: string): Promise<void> {
    await this.remove("post_bookmarks", postId, userId);
  }

  /** Adds a subscription. Returns true when newly created. */
  async subscribe(postId: string, userId: string): Promise<boolean> {
    return this.add("post_subscriptions", postId, userId);
  }

  async unsubscribe(postId: string, userId: string): Promise<void> {
    await this.remove("post_subscriptions", postId, userId);
  }

  // ---- personal lists (newest first) ----

  async listBookmarks(userId: string, limit = -1, offset = 0): Promise<PostBookmark[]> {
    return this.listRelations<PostBookmark>("post_bookmarks", userId, limit, offset);
  }

  async listSubscriptions(userId: string, limit = -1, offset = 0): Promise<PostSubscription[]> {
    return this.listRelations<PostSubscription>("post_subscriptions", userId, limit, offset);
  }

  async listLikes(userId: string, limit = -1, offset = 0): Promise<PostLike[]> {
    return this.listRelations<PostLike>("post_likes", userId, limit, offset);
  }

  /** Newest-first relations for a user. `limit = -1` means no limit (SQLite semantics). */
  private async listRelations<T>(
    table: string,
    userId: string,
    limit: number,
    offset: number
  ): Promise<T[]> {
    const result = await this.db
      .prepare(
        `SELECT * FROM ${table}
         WHERE user_id = ?
           AND post_id IN (SELECT id FROM posts WHERE status = 'published')
         ORDER BY created_at DESC, post_id DESC
         LIMIT ? OFFSET ?`
      )
      .bind(userId, limit, offset)
      .all<T>();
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

  /**
   * Inserts the relation if absent. Uses `INSERT OR IGNORE` and reports whether
   * a row was actually written, so concurrent requests cannot both count as a
   * transition.
   */
  private async add(table: string, postId: string, userId: string): Promise<boolean> {
    const result = (await this.db
      .prepare(`INSERT OR IGNORE INTO ${table} (post_id, user_id, created_at) VALUES (?, ?, ?)`)
      .bind(postId, userId, Date.now())
      .run()) as { meta?: { changes?: number } } | undefined;
    return (result?.meta?.changes ?? 0) > 0;
  }

  private async remove(table: string, postId: string, userId: string): Promise<void> {
    await this.db
      .prepare(`DELETE FROM ${table} WHERE post_id = ? AND user_id = ?`)
      .bind(postId, userId)
      .run();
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
