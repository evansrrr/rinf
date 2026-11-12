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
    <article className="px-4 py-6 transition-colors hover:bg-neutral-50 sm:px-6">
      <div className="flex gap-3 sm:gap-4">
        <Avatar
          name={authorName}
          src={author?.avatarUrl ?? undefined}
          size="md"
          className="mt-0.5 shrink-0"
        />

        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold leading-snug text-neutral-900 group-hover:text-primary sm:text-2xl">
            {title}
          </h2>

          <p className="mt-1.5 line-clamp-2 text-neutral-600">{excerpt}</p>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 text-sm text-neutral-500">
            <span className="font-medium text-neutral-700">{authorName}</span>
            <span className="text-neutral-300">·</span>
            <time>{timeAgo(createdAt)}</time>
            <span className="text-neutral-300">·</span>
            <span>{readTimeMinutes(excerpt)} min read</span>
          </div>
        </div>
      </div>
    </article>
  );
}
