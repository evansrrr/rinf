import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";

export async function loader({ params, context }: LoaderFunctionArgs) {
  const repo = new PostRepository(context.cloudflare.env.DB);
  const post = await repo.get(params.id ?? "");

  if (!post) {
    throw new Response("Not Found", { status: 404 });
  }

  return { post };
}

export default function PostPage() {
  const { post } = useLoaderData<typeof loader>();

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/" className="text-sm text-blue-600 hover:underline">
        ← Back to posts
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">{post.title}</h1>
      <time className="mt-1 block text-xs text-gray-400">
        {new Date(post.created_at).toLocaleString()}
      </time>
      <article className="mt-6 whitespace-pre-wrap text-gray-800">{post.content}</article>
    </main>
  );
}
