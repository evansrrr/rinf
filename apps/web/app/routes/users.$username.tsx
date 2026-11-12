import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Avatar, PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { authSettings, currentUser, markdownSettings, userProfile } from "../plugins.server";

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

  const [posts, markdown, viewer] = await Promise.all([
    new PostRepository(db).listByAuthor(user.id),
    markdownSettings(db),
    currentUser(db, request),
  ]);
  return {
    user,
    posts,
    markdownEnabled: markdown.enabled,
    isOwnProfile: Boolean(viewer && viewer.id === user.id),
  };
}

export default function UserPage() {
  const { user, posts, markdownEnabled, isOwnProfile } = useLoaderData<typeof loader>();

  return (
    <section className="space-y-6">
      <div className="flex items-center gap-4 rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
        <Avatar name={user.displayName} src={user.avatarUrl ?? undefined} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">{user.displayName}</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">@{user.username}</p>
          {user.bio && <p className="mt-2 text-sm text-neutral-700 dark:text-neutral-300">{user.bio}</p>}
        </div>
        {isOwnProfile && (
          <Link
            to="/settings/profile"
            aria-label="Settings"
            title="Settings"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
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
        <h2 className="mb-3 text-lg font-semibold text-neutral-800 dark:text-neutral-200">Posts</h2>
        {posts.length === 0 ? (
          <p className="text-sm text-neutral-500 dark:text-neutral-400">No posts yet.</p>
        ) : (
          <div className="divide-y divide-neutral-100 rounded-lg bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900">
            {posts.map((post) => (
              <Link key={post.id} to={`/posts/${post.id}`} className="group block">
                <PostCard
                  title={post.title}
                  excerpt={markdownEnabled ? markdownToPlainText(post.content) : post.content}
                  createdAt={post.created_at}
                  author={{ name: user.displayName, avatarUrl: user.avatarUrl }}
                />
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
