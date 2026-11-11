import type { D1DatabaseLike } from "./db";
import type { NewPost, Post } from "./types";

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

  async get(id: string): Promise<Post | null> {
    return this.db.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first<Post>();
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

  /** Updates a post's title and content, preserving its status. */
  async update(id: string, input: { title: string; content: string }): Promise<Post | null> {
    const current = await this.get(id);
    if (!current) return null;

    await this.db
      .prepare("UPDATE posts SET title = ?, content = ?, updated_at = ? WHERE id = ?")
      .bind(input.title, input.content, Date.now(), id)
      .run();

    return this.get(id);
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
