import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Avatar, PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { markdownSettings, postAuthors, postStats } from "../plugins.server";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("Home", "The latest posts from the community.");

export async function loader({ context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const posts = await new PostRepository(db).list();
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
  };
}

export default function Index() {
  const { posts, authors, markdownEnabled, likeCounts, commentCounts } =
    useLoaderData<typeof loader>();

  return (
    <section>
      <Link
        to="/posts/new"
        className="mb-5 flex items-center gap-3 rounded-lg border border-border-strong bg-surface p-3 transition-colors hover:border-primary"
      >
        <Avatar name="Anonymous" size="sm" />
        <span className="text-ink-muted">What's on your mind?</span>
      </Link>

      {posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong p-12 text-center">
          <p className="text-lg font-semibold text-ink-soft">No posts yet</p>
          <p className="mt-1 text-sm text-ink-muted">
            Be the first to share something with your community.
          </p>
          <Link
            to="/posts/new"
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
          >
            Write the first post
          </Link>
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
