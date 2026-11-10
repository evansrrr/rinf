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

  async create(input: NewPost): Promise<Post> {
    const post: Post = {
      id: crypto.randomUUID(),
      title: input.title,
      content: input.content,
      status: input.status ?? "published",
      created_at: Date.now(),
      updated_at: Date.now(),
    };

    await this.db
      .prepare(
        "INSERT INTO posts (id, title, content, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .bind(post.id, post.title, post.content, post.status, post.created_at, post.updated_at)
      .run();

    return post;
  }
}
