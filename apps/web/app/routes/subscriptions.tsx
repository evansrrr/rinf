import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository, type Post } from "@rinf/core";
import { PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { EngagementRepository } from "@rinf/plugin-engagement";
import { currentUser, markdownSettings, postAuthors, postStats } from "../plugins.server";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("common.subscriptions");

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const relations = await new EngagementRepository(db).listSubscriptions(user.id);
  const posts = await new PostRepository(db).listByIds(relations.map((r) => r.post_id));
  const byId = new Map(posts.map((post) => [post.id, post]));
  const ordered = relations.map((r) => byId.get(r.post_id)).filter((p): p is Post => Boolean(p));

  const [authors, markdown, stats] = await Promise.all([
    postAuthors(db, ordered),
    markdownSettings(db),
    postStats(db, ordered.map((post) => post.id)),
  ]);

  return {
    posts: ordered,
    authors: Object.fromEntries(authors),
    markdownEnabled: markdown.enabled,
    likeCounts: stats.likeCounts,
    commentCounts: stats.commentCounts,
  };
}

export default function Subscriptions() {
  const { posts, authors, markdownEnabled, likeCounts, commentCounts } =
    useLoaderData<typeof loader>();

  return (
    <section>
      <h1 className="mb-5 text-2xl font-bold text-ink">Subscriptions</h1>
      {posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong p-12 text-center">
          <p className="text-lg font-semibold text-ink-soft">No subscriptions yet</p>
          <p className="mt-1 text-sm text-ink-muted">
            Subscribe to a post to keep track of its discussion.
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
