export type CommentStatus = "published" | "hidden" | "deleted";

export interface Comment {
  id: string;
  post_id: string;
  author_id: string | null;
  parent_id: string | null;
  content: string;
  status: CommentStatus;
  created_at: number;
  updated_at: number;
}

export interface NewComment {
  postId: string;
  authorId?: string | null;
  parentId?: string | null;
  content: string;
}
