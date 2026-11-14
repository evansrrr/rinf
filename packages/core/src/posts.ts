import type { D1DatabaseLike } from "./db";
import type { NewPost, Post, PostStatus } from "./types";

/** Escapes LIKE wildcards (`%`, `_`, `\`) so user input matches literally. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * How far back search looks by default.
 *
 * D1 bills `rows_read`, and a `LIKE '%q%'` predicate cannot use an index, so it
 * touches every published row — on a year of forum traffic that is thousands of
 * rows per query. Bounding the scan with `created_at >= ?` turns it into an
 * indexed range scan, so the cost tracks recent activity instead of total
 * history. Callers that need old posts ask for `allTime`.
 *
 * Full-text search was considered and rejected: FTS5 is available in D1, but
 * neither tokenizer handles this content. `unicode61` treats a run of CJK as one
 * token (searching 学校 matches nothing), and `trigram` needs at least three
 * characters, so the most common two-character Chinese word — 物理, 数学 — never
 * matches. Covering those would mean falling back to LIKE anyway, keeping the scan
 * and adding trigger maintenance on top.
 */
export const SEARCH_WINDOW_DAYS = 365;

/** Characters of body text returned by search; long enough for a two-line excerpt. */
const SEARCH_EXCERPT_CHARS = 400;

export interface SearchOptions {
  limit?: number;
  offset?: number;
  /** Search the whole history instead of the last `SEARCH_WINDOW_DAYS`. */
  allTime?: boolean;
}

export class PostRepository {
  constructor(private db: D1DatabaseLike) {}

  async list(limit = 50, offset = 0): Promise<Post[]> {
    const result = await this.db
      .prepare(
        "SELECT * FROM posts WHERE status = 'published' ORDER BY created_at DESC LIMIT ? OFFSET ?"
      )
      .bind(limit, offset)
      .all<Post>();
    return result.results;
  }

  /**
   * Full-text-ish search over published posts by title or content, using
   * case-insensitive `LIKE` substring matching. The query is escaped so
   * `%`/`_`/`\` are treated literally rather than as wildcards.
   */
  async search(query: string, options: SearchOptions = {}): Promise<Post[]> {
    const { limit = 50, offset = 0, allTime = false } = options;
    const pattern = `%${escapeLike(query)}%`;
    const since = allTime ? 0 : Date.now() - SEARCH_WINDOW_DAYS * 24 * 60 * 60 * 1000;

    const result = await this.db
      .prepare(
        `SELECT id, title, substr(content, 1, ${SEARCH_EXCERPT_CHARS}) AS content,
                status, author_id, created_at, updated_at
         FROM posts
         WHERE status = 'published'
           AND created_at >= ?
           AND (title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\')
         ORDER BY (title LIKE ? ESCAPE '\\') DESC, created_at DESC
         LIMIT ? OFFSET ?`
      )
      .bind(since, pattern, pattern, pattern, limit, offset)
      .all<Post>();
    return result.results;
  }

  async get(id: string): Promise<Post | null> {
    return this.db.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first<Post>();
  }

  /** Fetches published posts by id, e.g. a user's bookmarked/subscribed set. */
  async listByIds(ids: string[], limit = 100): Promise<Post[]> {
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => "?").join(", ");
    const result = await this.db
      .prepare(
        `SELECT * FROM posts WHERE id IN (${placeholders}) AND status = 'published' ORDER BY created_at DESC LIMIT ?`
      )
      .bind(...ids, limit)
      .all<Post>();
    return result.results;
  }

  async listByAuthor(authorId: string, limit = 50, offset = 0): Promise<Post[]> {
    const result = await this.db
      .prepare(
        "SELECT * FROM posts WHERE author_id = ? AND status = 'published' ORDER BY created_at DESC LIMIT ? OFFSET ?"
      )
      .bind(authorId, limit, offset)
      .all<Post>();
    return result.results;
  }

  /** Soft-deletes a post by marking it hidden (kept for moderation audit). */
  async softDelete(id: string): Promise<void> {
    await this.db
      .prepare("UPDATE posts SET status = 'hidden', updated_at = ? WHERE id = ?")
      .bind(Date.now(), id)
      .run();
  }

  /**
   * Updates a post's title and content, optionally changing its status.
   * Without a `status`, the existing status is preserved.
   */
  async update(
    id: string,
    input: { title: string; content: string; status?: PostStatus }
  ): Promise<Post | null> {
    const current = await this.get(id);
    if (!current) return null;
    const status = input.status ?? current.status;

    await this.db
      .prepare("UPDATE posts SET title = ?, content = ?, status = ?, updated_at = ? WHERE id = ?")
      .bind(input.title, input.content, status, Date.now(), id)
      .run();

    return this.get(id);
  }

  /** Changes a post's status (e.g. restore a hidden post, or re-submit for review). */
  async setStatus(id: string, status: PostStatus): Promise<void> {
    await this.db
      .prepare("UPDATE posts SET status = ?, updated_at = ? WHERE id = ?")
      .bind(status, Date.now(), id)
      .run();
  }

  async create(input: NewPost): Promise<Post> {
    const post: Post = {
      id: crypto.randomUUID(),
      title: input.title,
      content: input.content,
      status: input.status ?? "published",
      author_id: input.authorId ?? null,
      created_at: Date.now(),
      updated_at: Date.now(),
    };

    // The `author_id` column is added by the auth plugin, so it only exists
    // when auth is installed. Include it only when an author is provided so
    // the minimal (auth-less) build never references the column.
    if (input.authorId) {
      await this.db
        .prepare(
          "INSERT INTO posts (id, title, content, status, author_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(
          post.id,
          post.title,
          post.content,
          post.status,
          post.author_id,
          post.created_at,
          post.updated_at
        )
        .run();
    } else {
      await this.db
        .prepare(
          "INSERT INTO posts (id, title, content, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .bind(post.id, post.title, post.content, post.status, post.created_at, post.updated_at)
        .run();
    }

    return post;
  }
}
