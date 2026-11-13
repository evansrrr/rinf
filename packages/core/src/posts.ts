import type { D1DatabaseLike } from "./db";
import type { NewPost, Post, PostStatus } from "./types";

/** Escapes LIKE wildcards (`%`, `_`, `\`) so user input matches literally. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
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
  async search(query: string, limit = 50, offset = 0): Promise<Post[]> {
    const pattern = `%${escapeLike(query)}%`;
    const result = await this.db
      .prepare(
        "SELECT * FROM posts WHERE status = 'published' AND (title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\') ORDER BY created_at DESC LIMIT ? OFFSET ?"
      )
      .bind(pattern, pattern, limit, offset)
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
