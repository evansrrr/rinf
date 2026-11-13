import type { D1DatabaseLike } from "@rinf/core";
import type { Comment, NewComment } from "./types";

export class CommentRepository {
  constructor(private db: D1DatabaseLike) {}

  /** Published comment counts for a batch of posts, keyed by post id. */
  async getCommentCounts(postIds: string[]): Promise<Map<string, number>> {
    if (postIds.length === 0) return new Map();
    const placeholders = postIds.map(() => "?").join(", ");
    const rows = await this.db
      .prepare(
        `SELECT post_id, COUNT(*) AS n FROM comments WHERE post_id IN (${placeholders}) AND status = 'published' GROUP BY post_id`
      )
      .bind(...postIds)
      .all<{ post_id: string; n: number }>();
    return new Map(rows.results.map((row) => [row.post_id, row.n]));
  }

  async listByPost(postId: string): Promise<Comment[]> {
    const result = await this.db
      .prepare(
        "SELECT * FROM comments WHERE post_id = ? AND status = 'published' ORDER BY created_at ASC"
      )
      .bind(postId)
      .all<Comment>();
    return result.results;
  }

  async findById(id: string): Promise<Comment | null> {
    return this.db.prepare("SELECT * FROM comments WHERE id = ?").bind(id).first<Comment>();
  }

  async create(input: NewComment): Promise<Comment> {
    const now = Date.now();
    const comment: Comment = {
      id: crypto.randomUUID(),
      post_id: input.postId,
      author_id: input.authorId ?? null,
      parent_id: input.parentId ?? null,
      content: input.content,
      status: "published",
      created_at: now,
      updated_at: now,
    };

    await this.db
      .prepare(
        "INSERT INTO comments (id, post_id, author_id, parent_id, content, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(
        comment.id,
        comment.post_id,
        comment.author_id,
        comment.parent_id,
        comment.content,
        comment.status,
        comment.created_at,
        comment.updated_at
      )
      .run();

    return comment;
  }

  async delete(id: string): Promise<void> {
    await this.db.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
  }

  async update(id: string, content: string): Promise<Comment | null> {
    const current = await this.findById(id);
    if (!current) return null;

    await this.db
      .prepare("UPDATE comments SET content = ?, updated_at = ? WHERE id = ?")
      .bind(content, Date.now(), id)
      .run();

    return this.findById(id);
  }
}
