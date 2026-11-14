import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useT } from "@rinf/i18n";
import { PostRepository } from "@rinf/core";
import { Avatar, PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { markdownSettings, postAuthors, postStats } from "../plugins.server";
import { pageMeta } from "../lib/meta";
import { PAGE_SIZE, parsePageParam, splitPage } from "../lib/pagination";
import { Pagination } from "../components/Pagination";

export const meta = pageMeta("home.title", "home.description");

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const page = parsePageParam(new URL(request.url).searchParams.get("page"));
  const offset = (page - 1) * PAGE_SIZE;

  // One row beyond the page tells us whether "next" exists, without a COUNT.
  const rows = await new PostRepository(db).list(PAGE_SIZE + 1, offset);
  const { items: posts, hasMore } = splitPage(rows);

  const [authors, markdown, stats] = await Promise.all([
    postAuthors(db, posts),
    markdownSettings(db),
    postStats(db, posts.map((post) => post.id)),
  ]);

  return {
    posts,
    authors: Object.fromEntries(authors),
    markdownEnabled: markdown.enabled,
    likeCounts: stats.likeCounts,
    commentCounts: stats.commentCounts,
    page,
    hasMore,
  };
}

export default function Index() {
  const { posts, authors, markdownEnabled, likeCounts, commentCounts, page, hasMore } =
    useLoaderData<typeof loader>();
  const t = useT();

  return (
    <section>
      <Link
        to="/posts/new"
        className="mb-5 flex items-center gap-3 rounded-lg border border-border-strong bg-surface p-3 transition-colors hover:border-primary"
      >
        <Avatar name={t("post.anonymous")} size="sm" />
        <span className="text-ink-muted">{t("home.prompt")}</span>
      </Link>

      {posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong p-12 text-center">
          <p className="text-lg font-semibold text-ink-soft">{t("home.emptyTitle")}</p>
          <p className="mt-1 text-sm text-ink-muted">{t("home.emptyBody")}</p>
          <Link
            to="/posts/new"
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
          >
            {t("home.emptyCta")}
          </Link>
        </div>
      ) : (
        <>
          <div className="divide-y divide-border rounded-lg bg-surface shadow-sm">
            {posts.map((post) => {
              const author = post.author_id ? authors[post.author_id] : undefined;
              return (
                <PostCard
                  key={post.id}
                  href={`/posts/${post.id}`}
                  authorHref={author ? `/users/${author.username}` : undefined}
                  title={post.title}
                  excerpt={markdownEnabled ? markdownToPlainText(post.content) : post.content}
                  createdAt={post.created_at}
                  author={
                    author ? { name: author.displayName, avatarUrl: author.avatarUrl } : undefined
                  }
                  likeCount={likeCounts[post.id]}
                  commentCount={commentCounts[post.id]}
                />
              );
            })}
          </div>

          <Pagination page={page} hasMore={hasMore} />
        </>
      )}
    </section>
  );
}
