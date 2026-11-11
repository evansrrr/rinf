import { redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import {
  adminApprovePost,
  adminPendingPosts,
  adminRejectPost,
  postAuthors,
} from "../plugins.server";
import { requireModerator } from "./admin/guards.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireModerator(db, request);

  const posts = await adminPendingPosts(db);
  const authors = await postAuthors(db, posts);
  return { posts, authors: Object.fromEntries(authors) };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireModerator(db, request);

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");
  const postId = String(formData.get("post_id") ?? "");

  if (postId) {
    if (intent === "approve") await adminApprovePost(db, postId);
    if (intent === "reject") await adminRejectPost(db, postId);
  }

  return redirect("/moderation");
}

export default function Moderation() {
  const { posts, authors } = useLoaderData<typeof loader>();

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold text-neutral-900">Moderation</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Review posts before they go live. Approved posts are published; rejected posts are hidden.
      </p>

      {posts.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">No posts awaiting review.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {posts.map((post) => (
            <li key={post.id} className="rounded-lg border border-neutral-200 bg-white p-5">
              <p className="text-xs text-neutral-500">
                by {authors[post.author_id ?? ""]?.displayName ?? "Anonymous"} ·{" "}
                {new Date(post.created_at).toLocaleString("en-US")}
              </p>
              <h2 className="mt-1 text-lg font-bold text-neutral-900">{post.title}</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">
                {post.content}
              </p>

              <form method="post" className="mt-4 flex items-center gap-3">
                <input type="hidden" name="post_id" value={post.id} />
                <Button type="submit" name="intent" value="approve">
                  Approve
                </Button>
                <Button type="submit" name="intent" value="reject" variant="secondary">
                  Reject
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
