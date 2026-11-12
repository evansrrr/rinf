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
    <article className="px-4 py-6 transition-colors hover:bg-muted sm:px-6">
      <div className="flex gap-3 sm:gap-4">
        <Avatar
          name={authorName}
          src={author?.avatarUrl ?? undefined}
          size="md"
          className="mt-0.5 shrink-0"
        />

        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold leading-snug text-ink group-hover:text-primary sm:text-2xl">
            {title}
          </h2>

          <p className="mt-1.5 line-clamp-2 text-ink-soft">{excerpt}</p>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-muted">
            <span className="font-medium text-ink-soft">{authorName}</span>
            <span className="text-ink-faint">·</span>
            <time>{timeAgo(createdAt)}</time>
            <span className="text-ink-faint">·</span>
            <span>{readTimeMinutes(excerpt)} min read</span>
          </div>
        </div>
      </div>
    </article>
  );
}
