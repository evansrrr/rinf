import { Form, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { markdownSettings, postAuthors, postStats } from "../plugins.server";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("Search");

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();

  if (!query) {
    return {
      query: "",
      posts: [],
      authors: {},
      markdownEnabled: false,
      likeCounts: {},
      commentCounts: {},
    };
  }

  const posts = await new PostRepository(db).search(query);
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
  };
}

export default function Search() {
  const { query, posts, authors, markdownEnabled, likeCounts, commentCounts } =
    useLoaderData<typeof loader>();

  return (
    <section>
      <h1 className="mb-4 text-2xl font-bold text-ink">Search</h1>

      <Form method="get" action="/search" className="mb-5 flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search posts by title or content..."
          aria-label="Search posts"
          autoFocus
          className="h-10 w-full max-w-md rounded-md border border-border-strong px-3 text-sm placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          className="rounded-md bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
        >
          Search
        </button>
      </Form>

      {query ? (
        <p className="mb-4 text-sm text-ink-muted">
          {posts.length} {posts.length === 1 ? "result" : "results"} for{" "}
          <span className="font-medium text-ink-soft">“{query}”</span>
        </p>
      ) : (
        <p className="mb-4 text-sm text-ink-muted">Type a query to search posts.</p>
      )}

      {query && posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong p-12 text-center">
          <p className="text-lg font-semibold text-ink-soft">No results</p>
          <p className="mt-1 text-sm text-ink-muted">
            No posts match “{query}”. Try different keywords.
          </p>
        </div>
      ) : (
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
      )}
    </section>
  );
}
