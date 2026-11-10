export type PostStatus = "published" | "pending" | "hidden";

export interface Post {
  id: string;
  title: string;
  content: string;
  status: PostStatus;
  /**
   * Opaque author identifier. Core treats this as a plain foreign key string
   * and never resolves it — the `auth` plugin owns the `users` table and this
   * column, and is responsible for turning the id into display data.
   */
  author_id?: string | null;
  created_at: number;
  updated_at: number;
}

export interface NewPost {
  title: string;
  content: string;
  status?: PostStatus;
  authorId?: string | null;
}
