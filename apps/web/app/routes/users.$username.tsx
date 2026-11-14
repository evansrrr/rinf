import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { PostRepository } from "@rinf/core";
import { Avatar, PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import {
  authSettings,
  currentUser,
  markdownSettings,
  postStats,
  userProfile,
} from "../plugins.server";
import { SITE_NAME } from "../lib/meta";

export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: data ? `${data.user.displayName} (@${data.user.username}) · ${SITE_NAME}` : SITE_NAME },
];

export async function loader({ params, request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const settings = await authSettings(db);
  if (!settings.profile.userPage) {
    throw new Response("Not Found", { status: 404 });
  }

  const user = await userProfile(db, params.username ?? "");
  if (!user) {
    throw new Response("Not Found", { status: 404 });
  }

  const posts = await new PostRepository(db).listByAuthor(user.id);
  const [markdown, viewer, stats] = await Promise.all([
    markdownSettings(db),
    currentUser(db, request),
    postStats(db, posts.map((post) => post.id)),
  ]);
  return {
    user,
    posts,
    markdownEnabled: markdown.enabled,
    isOwnProfile: Boolean(viewer && viewer.id === user.id),
    likeCounts: stats.likeCounts,
    commentCounts: stats.commentCounts,
  };
}

export default function UserPage() {
  const { user, posts, markdownEnabled, isOwnProfile, likeCounts, commentCounts } =
    useLoaderData<typeof loader>();

  return (
    <section className="space-y-6">
      <div className="flex items-center gap-4 rounded-lg border border-border bg-surface p-6">
        <Avatar name={user.displayName} src={user.avatarUrl ?? undefined} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-ink">{user.displayName}</h1>
          <p className="text-sm text-ink-muted">@{user.username}</p>
          {user.bio && <p className="mt-2 text-sm text-ink-soft">{user.bio}</p>}
        </div>
        {isOwnProfile && (
          <Link
            to="/settings/profile"
            aria-label="Settings"
            title="Settings"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-muted hover:text-ink"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
            >
              <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </Link>
        )}
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold text-ink">Posts</h2>
        {posts.length === 0 ? (
          <p className="text-sm text-ink-muted">No posts yet.</p>
        ) : (
          <div className="divide-y divide-border rounded-lg bg-surface shadow-sm">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                href={`/posts/${post.id}`}
                title={post.title}
                excerpt={markdownEnabled ? markdownToPlainText(post.content) : post.content}
                createdAt={post.created_at}
                author={{ name: user.displayName, avatarUrl: user.avatarUrl }}
                likeCount={likeCounts[post.id]}
                commentCount={commentCounts[post.id]}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
