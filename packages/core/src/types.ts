export type PostStatus = "published" | "pending" | "hidden";

export interface Post {
  id: string;
  title: string;
  content: string;
  status: PostStatus;
  created_at: number;
  updated_at: number;
}

export interface NewPost {
  title: string;
  content: string;
  status?: PostStatus;
}
