import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Avatar, PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { authSettings, markdownSettings, userProfile } from "../plugins.server";

export async function loader({ params, context }: LoaderFunctionArgs) {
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
  const markdown = await markdownSettings(db);
  return { user, posts, markdownEnabled: markdown.enabled };
}

export default function UserPage() {
  const { user, posts, markdownEnabled } = useLoaderData<typeof loader>();

  return (
    <section className="space-y-6">
      <div className="flex items-center gap-4 rounded-lg border border-neutral-200 bg-white p-6">
        <Avatar name={user.displayName} src={user.avatarUrl ?? undefined} size="lg" />
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">{user.displayName}</h1>
          <p className="text-sm text-neutral-500">@{user.username}</p>
          {user.bio && <p className="mt-2 text-sm text-neutral-700">{user.bio}</p>}
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold text-neutral-800">Posts</h2>
        {posts.length === 0 ? (
          <p className="text-sm text-neutral-500">No posts yet.</p>
        ) : (
          <div className="divide-y divide-neutral-100 rounded-lg bg-white shadow-sm">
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
