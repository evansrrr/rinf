import { Avatar } from "./Avatar";
import { readTimeMinutes, timeAgo } from "./format";

export interface PostAuthor {
  name: string;
  avatarUrl?: string | null;
}

export interface PostCardProps {
  title: string;
  excerpt: string;
  createdAt: number;
  author?: PostAuthor | null;
}

export function PostCard({ title, excerpt, createdAt, author }: PostCardProps) {
  const authorName = author?.name ?? "Anonymous";

  return (
    <article className="px-4 py-4 transition-colors hover:bg-neutral-50 sm:px-5">
      <div className="flex items-center gap-2">
        <Avatar name={authorName} src={author?.avatarUrl ?? undefined} size="sm" />
        <span className="text-sm text-neutral-700">{authorName}</span>
        <span className="text-sm text-neutral-300">·</span>
        <time className="text-sm text-neutral-500">{timeAgo(createdAt)}</time>
      </div>

      <h2 className="mt-2 text-2xl font-bold leading-tight text-neutral-900 group-hover:text-primary">
        {title}
      </h2>

      <p className="mt-1 line-clamp-2 text-neutral-600">{excerpt}</p>

      <div className="mt-3 text-sm text-neutral-500">{readTimeMinutes(excerpt)} min read</div>
    </article>
  );
}
