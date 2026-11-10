import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Avatar, readTimeMinutes } from "@rinf/ui";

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
    <article className="rounded-lg border border-neutral-200 bg-white p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <Avatar name="Anonymous" />
        <div>
          <p className="text-sm font-medium text-neutral-800">Anonymous</p>
          <p className="text-xs text-neutral-500">
            {new Date(post.created_at).toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
            })}{" "}
            · {readTimeMinutes(post.content)} min read
          </p>
        </div>
      </div>

      <h1 className="mt-6 text-3xl font-bold leading-tight text-neutral-900 sm:text-4xl">
        {post.title}
      </h1>

      <div className="mt-6 border-t border-neutral-100 pt-6">
        <div className="whitespace-pre-wrap text-lg leading-relaxed text-neutral-800">
          {post.content}
        </div>
      </div>
    </article>
  );
}
