import { Link } from "react-router";
import { useI18n } from "@rinf/i18n";
import { Avatar } from "./Avatar";
import { readTimeMinutes, timeAgo } from "./format";

export interface PostAuthor {
  name: string;
  avatarUrl?: string | null;
}

export interface PostCardProps {
  /** Link target for the post title/body. */
  href: string;
  /** Optional link target for the author avatar (e.g. the user profile). */
  authorHref?: string;
  title: string;
  excerpt: string;
  createdAt: number;
  author?: PostAuthor | null;
  likeCount?: number;
  commentCount?: number;
}

export function PostCard({
  href,
  authorHref,
  title,
  excerpt,
  createdAt,
  author,
  likeCount,
  commentCount,
}: PostCardProps) {
  const { locale, t } = useI18n();
  const authorName = author?.name ?? t("post.anonymous");

  return (
    <article className="px-4 py-6 transition-colors hover:bg-muted sm:px-6">
      <div className="flex gap-3 sm:gap-4">
        {authorHref ? (
          <Link
            to={authorHref}
            className="mt-0.5 shrink-0 transition-opacity hover:opacity-80"
          >
            <Avatar name={authorName} src={author?.avatarUrl ?? undefined} size="md" />
          </Link>
        ) : (
          <div className="mt-0.5 shrink-0">
            <Avatar name={authorName} src={author?.avatarUrl ?? undefined} size="md" />
          </div>
        )}

        <Link to={href} className="group min-w-0 flex-1">
          <h2 className="text-xl font-bold leading-snug text-ink transition-colors group-hover:text-primary sm:text-2xl">
            {title}
          </h2>

          <p className="mt-1.5 line-clamp-2 text-ink-soft">{excerpt}</p>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-muted">
            <span className="font-medium text-ink-soft">{authorName}</span>
            <span className="text-ink-faint">·</span>
            <time>{timeAgo(createdAt, locale)}</time>
            <span className="text-ink-faint">·</span>
            <span>{t("post.minRead", { minutes: readTimeMinutes(excerpt) })}</span>

            {(commentCount != null || likeCount != null) && (
              <span className="ml-auto inline-flex items-center gap-3">
                {commentCount != null && (
                  <span className="inline-flex items-center gap-1">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    >
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                    {commentCount}
                  </span>
                )}
                {likeCount != null && (
                  <span className="inline-flex items-center gap-1">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    >
                      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z" />
                    </svg>
                    {likeCount}
                  </span>
                )}
              </span>
            )}
          </div>
        </Link>
      </div>
    </article>
  );
}
