import { Avatar } from "./Avatar";
import { readTimeMinutes, timeAgo } from "./format";

export interface PostCardProps {
  title: string;
  excerpt: string;
  createdAt: number;
}

export function PostCard({ title, excerpt, createdAt }: PostCardProps) {
  return (
    <article className="px-4 py-4 transition-colors hover:bg-neutral-50 sm:px-5">
      <div className="flex items-center gap-2">
        <Avatar name="Anonymous" size="sm" />
        <span className="text-sm text-neutral-700">Anonymous</span>
        <span className="text-sm text-neutral-300">·</span>
        <time className="text-sm text-neutral-500">{timeAgo(createdAt)}</time>
      </div>

      <h2 className="mt-2 text-xl font-bold leading-snug text-neutral-900 group-hover:text-primary sm:text-2xl">
        {title}
      </h2>

      <p className="mt-1 line-clamp-2 text-neutral-600">{excerpt}</p>

      <div className="mt-3 text-sm text-neutral-500">{readTimeMinutes(excerpt)} min read</div>
    </article>
  );
}
