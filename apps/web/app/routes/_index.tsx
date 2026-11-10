import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { PostCard } from "@rinf/ui";

export async function loader({ context }: LoaderFunctionArgs) {
  const repo = new PostRepository(context.cloudflare.env.DB);
  const posts = await repo.list();
  return { posts };
}

export default function Index() {
  const { posts } = useLoaderData<typeof loader>();

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">rinf</h1>
        <Link
          to="/posts/new"
          className="rounded-lg bg-blue-600 px-4 py-2 text-white transition-colors hover:bg-blue-700"
        >
          New post
        </Link>
      </header>

      {posts.length === 0 ? (
        <p className="text-gray-500">No posts yet. Be the first to share something.</p>
      ) : (
        <ul className="space-y-4">
          {posts.map((post) => (
            <li key={post.id}>
              <Link to={`/posts/${post.id}`} className="block">
                <PostCard title={post.title} excerpt={post.content} createdAt={post.created_at} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
