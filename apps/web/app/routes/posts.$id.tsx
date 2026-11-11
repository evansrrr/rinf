import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Avatar, readTimeMinutes } from "@rinf/ui";
import { CommentRepository, CommentSection, type CommentAuthor } from "@rinf/plugin-comments";
import { commentSettings, currentUser, userHasPermission, usersById } from "../plugins.server";

export async function loader({ params, request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const post = await new PostRepository(db).get(params.id ?? "");
  if (!post) {
    throw new Response("Not Found", { status: 404 });
  }

  const user = await currentUser(db, request);

  // Pending posts are only visible to their author or a moderator.
  if (post.status === "pending") {
    const isAuthor = Boolean(user && user.id === post.author_id);
    const canModerate = Boolean(
      user && (await userHasPermission(db, user.id, "post:moderate"))
    );
    if (!isAuthor && !canModerate) {
      throw new Response("Not Found", { status: 404 });
    }
  }

  const comments = await new CommentRepository(db).listByPost(post.id);
  const ids = [
    ...comments.map((comment) => comment.author_id),
    post.author_id,
  ].filter((id): id is string => Boolean(id));

  const authors = await usersById(db, [...new Set(ids)]);
  const author = post.author_id ? authors.get(post.author_id) : undefined;

  const commentAuthors: Record<string, CommentAuthor> = {};
  for (const [id, user] of authors) {
    commentAuthors[id] = { name: user.displayName, avatarUrl: user.avatarUrl };
  }

  const settings = await commentSettings(db);

  return {
    post,
    author,
    comments,
    commentAuthors,
    canComment: Boolean(user) || settings.allowAnonymous,
    isPending: post.status === "pending",
  };
}

export default function PostPage() {
  const { post, author, comments, commentAuthors, canComment, isPending } =
    useLoaderData<typeof loader>();
  const authorName = author?.displayName ?? "Anonymous";

  return (
    <div>
      {isPending && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This post is awaiting moderation and is not yet publicly visible.
        </div>
      )}
      <article className="rounded-lg border border-neutral-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <Avatar name={authorName} src={author?.avatarUrl ?? undefined} />
          <div>
            <p className="text-sm font-medium text-neutral-800">{authorName}</p>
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

      <CommentSection
        postId={post.id}
        comments={comments}
        authors={commentAuthors}
        canComment={canComment}
      />
    </div>
  );
}
