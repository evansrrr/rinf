import { Form, Link, useLoaderData, useSearchParams } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useT } from "@rinf/i18n";
import { PostRepository } from "@rinf/core";
import { PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { markdownSettings, postAuthors, postStats } from "../plugins.server";
import { pageMeta } from "../lib/meta";
import { PAGE_SIZE, parsePageParam, splitPage } from "../lib/pagination";
import { Pagination } from "../components/Pagination";

export const meta = pageMeta("search.title");

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();
  const page = parsePageParam(url.searchParams.get("page"));
  // Old posts are opt-in: the default scan is bounded so a query costs a range of
  // recent rows instead of the whole table.
  const allTime = url.searchParams.get("all") === "1";

  if (!query) {
    return {
      query: "",
      posts: [],
      authors: {},
      markdownEnabled: false,
      likeCounts: {},
      commentCounts: {},
      page: 1,
      hasMore: false,
      allTime,
    };
  }

  const offset = (page - 1) * PAGE_SIZE;
  const rows = await new PostRepository(db).search(query, {
    limit: PAGE_SIZE + 1,
    offset,
    allTime,
  });
  const { items: posts, hasMore } = splitPage(rows);

  const [authors, markdown, stats] = await Promise.all([
    postAuthors(db, posts),
    markdownSettings(db),
    postStats(db, posts.map((post) => post.id)),
  ]);
  return {
    query,
    posts,
    authors: Object.fromEntries(authors),
    markdownEnabled: markdown.enabled,
    likeCounts: stats.likeCounts,
    commentCounts: stats.commentCounts,
    page,
    hasMore,
    allTime,
  };
}

export default function Search() {
  const {
    query,
    posts,
    authors,
    markdownEnabled,
    likeCounts,
    commentCounts,
    page,
    hasMore,
    allTime,
  } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const t = useT();

  const allTimeHref = (() => {
    const next = new URLSearchParams(searchParams);
    next.set("all", "1");
    next.delete("page");
    return `?${next.toString()}`;
  })();

  return (
    <section>
      <h1 className="mb-4 text-2xl font-bold text-ink">{t("search.title")}</h1>

      <Form method="get" action="/search" className="mb-5 flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder={t("search.placeholder")}
          aria-label={t("search.title")}
          autoFocus
          className="h-10 w-full max-w-md rounded-md border border-border-strong px-3 text-sm placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          className="rounded-md bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
        >
          {t("common.search")}
        </button>
      </Form>

      {query ? (
        <div className="mb-4 flex flex-wrap items-baseline gap-x-2 text-sm text-ink-muted">
          <span>
            {page === 1
              ? posts.length === 1
                ? t("search.resultOne", { query })
                : t("search.resultMany", { count: posts.length, query })
              : t("home.page", { page })}
          </span>
          <span className="text-ink-faint">·</span>
          {allTime ? (
            <span>{t("search.allTimeNote")}</span>
          ) : (
            <span>
              {t("search.windowNote")}{" "}
              <Link to={allTimeHref} className="font-medium text-primary hover:underline">
                {t("search.searchAllTime")}
              </Link>
            </span>
          )}
        </div>
      ) : (
        <p className="mb-4 text-sm text-ink-muted">{t("search.intro")}</p>
      )}

      {query && posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong p-12 text-center">
          <p className="text-lg font-semibold text-ink-soft">{t("search.noResultsTitle")}</p>
          <p className="mt-1 text-sm text-ink-muted">{t("search.noResultsBody", { query })}</p>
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
