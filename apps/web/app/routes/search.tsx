import { Form, Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { markdownSettings, postAuthors } from "../plugins.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();

  if (!query) {
    return { query: "", posts: [], authors: {}, markdownEnabled: false };
  }

  const posts = await new PostRepository(db).search(query);
  const authors = await postAuthors(db, posts);
  const markdown = await markdownSettings(db);
  return {
    query,
    posts,
    authors: Object.fromEntries(authors),
    markdownEnabled: markdown.enabled,
  };
}

export default function Search() {
  const { query, posts, authors, markdownEnabled } = useLoaderData<typeof loader>();

  return (
    <section>
      <h1 className="mb-4 text-2xl font-bold text-neutral-900 dark:text-neutral-100">Search</h1>

      <Form method="get" action="/search" className="mb-5 flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search posts by title or content..."
          aria-label="Search posts"
          autoFocus
          className="h-10 w-full max-w-md rounded-md border border-neutral-300 dark:border-neutral-700 px-3 text-sm placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          className="rounded-md bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
        >
          Search
        </button>
      </Form>

      {query ? (
        <p className="mb-4 text-sm text-neutral-500 dark:text-neutral-400">
          {posts.length} {posts.length === 1 ? "result" : "results"} for{" "}
          <span className="font-medium text-neutral-700 dark:text-neutral-300">“{query}”</span>
        </p>
      ) : (
        <p className="mb-4 text-sm text-neutral-500 dark:text-neutral-400">Type a query to search posts.</p>
      )}

      {query && posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 p-12 text-center">
          <p className="text-lg font-semibold text-neutral-700 dark:text-neutral-300">No results</p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            No posts match “{query}”. Try different keywords.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 rounded-lg bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900">
          {posts.map((post) => {
            const author = post.author_id ? authors[post.author_id] : undefined;
            return (
              <Link key={post.id} to={`/posts/${post.id}`} className="group block">
                <PostCard
                  title={post.title}
                  excerpt={markdownEnabled ? markdownToPlainText(post.content) : post.content}
                  createdAt={post.created_at}
                  author={
                    author ? { name: author.displayName, avatarUrl: author.avatarUrl } : undefined
                  }
                />
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
