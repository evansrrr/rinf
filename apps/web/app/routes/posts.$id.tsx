import { CsrfField } from "../components/CsrfField";
import { Link, useLoaderData, useRouteLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Avatar, readTimeMinutes } from "@rinf/ui";
import { CommentRepository, CommentSection, type CommentAuthor } from "@rinf/plugin-comments";
import { MarkdownEditor, renderMarkdown } from "@rinf/plugin-markdown";
import { PostActions } from "../components/PostActions";
import {
  commentSettings,
  currentUser,
  engagementForPosts,
  markdownSettings,
  superAdmin,
  userHasPermission,
  usersById,
} from "../plugins.server";

export async function loader({ params, request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const post = await new PostRepository(db).get(params.id ?? "");
  if (!post) {
    throw new Response("Not Found", { status: 404 });
  }

  const user = await currentUser(db, request);

  // Non-published posts are restricted: pending posts are visible to their
  // author or a moderator; hidden (removed) posts are visible to their author
  // (so they can appeal) or a moderator.
  if (post.status !== "published") {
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
  const markdown = await markdownSettings(db);

  const engagement = await engagementForPosts(db, [post.id], user?.id ?? null);

  const isAdmin = user ? await superAdmin(db, user.id) : false;
  const canDeleteAnyPost = user
    ? await userHasPermission(db, user.id, "post:delete:any")
    : false;
  const canEditAnyPost = user
    ? await userHasPermission(db, user.id, "post:edit:any")
    : false;
  const canDeleteAnyComment = user
    ? await userHasPermission(db, user.id, "comment:delete:any")
    : false;
  const canEditAnyComment = user
    ? await userHasPermission(db, user.id, "comment:edit:any")
    : false;

  const canEditPost = Boolean(
    user && (isAdmin || canEditAnyPost || post.author_id === user.id)
  );

  const canDeletePost = Boolean(
    user && (isAdmin || canDeleteAnyPost || post.author_id === user.id)
  );

  const deletableComments: Record<string, boolean> = {};
  for (const comment of comments) {
    const isOwnComment = user && comment.author_id === user.id;
    const isOwnPost = user && post.author_id === user.id;
    deletableComments[comment.id] = Boolean(
      user && (isAdmin || canDeleteAnyComment || isOwnComment || isOwnPost)
    );
  }

  const editableComments: Record<string, boolean> = {};
  for (const comment of comments) {
    const isOwnComment = user && comment.author_id === user.id;
    editableComments[comment.id] = Boolean(
      user && (isAdmin || canEditAnyComment || isOwnComment)
    );
  }

  return {
    post,
    author,
    comments,
    commentAuthors,
    canComment: Boolean(user) || settings.allowAnonymous,
    isPending: post.status === "pending",
    isRemoved: post.status === "hidden",
    isOwnPost: Boolean(user && post.author_id === user.id),
    canEditPost,
    canDeletePost,
    editableComments,
    deletableComments,
    canReport: Boolean(user),
    markdownEnabled: markdown.enabled,
    postHtml: markdown.enabled ? renderMarkdown(post.content) : null,
    engagement:
      engagement.get(post.id) ?? { likeCount: 0, liked: false, bookmarked: false, subscribed: false },
  };
}

export default function PostPage() {
  const {
    post,
    author,
    comments,
    commentAuthors,
    canComment,
    isPending,
    isRemoved,
    isOwnPost,
    canEditPost,
    canDeletePost,
    editableComments,
    deletableComments,
    canReport,
    markdownEnabled,
    postHtml,
    engagement,
  } = useLoaderData<typeof loader>();
  const authorName = author?.displayName ?? "Anonymous";
  const root = useRouteLoaderData<{ csrf?: string }>("root");

  return (
    <div>
      {isPending && (
        <div className="mb-4 rounded-lg border border-warning-border bg-warning-surface px-4 py-3 text-sm text-warning">
          This post is awaiting moderation and is not yet publicly visible.
        </div>
      )}
      {isRemoved && isOwnPost && (
        <div className="mb-4 rounded-lg border border-danger-border bg-danger-surface px-4 py-3 text-sm text-danger">
          This post was removed after a report.{" "}
          <a
            href={`/appeal?type=post&id=${post.id}`}
            className="font-medium underline hover:opacity-80"
          >
            Appeal this decision
          </a>
        </div>
      )}
      <article className="rounded-lg border border-border bg-surface p-6 sm:p-8">
        <div className="flex items-center gap-3">
          {author ? (
            <Link
              to={`/users/${author.username}`}
              className="shrink-0 transition-opacity hover:opacity-80"
            >
              <Avatar name={authorName} src={author.avatarUrl ?? undefined} />
            </Link>
          ) : (
            <Avatar name={authorName} />
          )}
          <div>
            <p className="text-sm font-medium text-ink">{authorName}</p>
            <p className="text-xs text-ink-muted">
              {new Date(post.created_at).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}{" "}
              · {readTimeMinutes(post.content)} min read
            </p>
          </div>

          {(canEditPost || canDeletePost || canReport) && (
            <span className="ml-auto flex items-center gap-3">
              {canReport && (
                <a
                  href={`/report?type=post&id=${post.id}`}
                  className="text-sm text-ink-faint transition-colors hover:text-primary"
                >
                  Report
                </a>
              )}
              {canEditPost && (
                <a
                  href={`/posts/${post.id}/edit`}
                  className="text-sm text-ink-faint transition-colors hover:text-primary"
                >
                  Edit
                </a>
              )}
              {canDeletePost && (
                <form method="post" action={`/posts/${post.id}/delete`}>
                  <CsrfField />
                  <button
                    type="submit"
                    className="text-sm text-ink-faint transition-colors hover:text-danger"
                  >
                    Delete
                  </button>
                </form>
              )}
            </span>
          )}
        </div>

        <h1 className="mt-6 text-3xl font-bold leading-tight text-ink sm:text-4xl">
          {post.title}
        </h1>

        <div className="mt-6 border-t border-border pt-6">
          {postHtml != null ? (
            <div
              className="markdown-body text-lg leading-relaxed text-ink"
              dangerouslySetInnerHTML={{ __html: postHtml }}
            />
          ) : (
            <div className="whitespace-pre-wrap text-lg leading-relaxed text-ink">
              {post.content}
            </div>
          )}
        </div>

        <PostActions postId={post.id} engagement={engagement} isOwnPost={isOwnPost} />
      </article>

      <CommentSection
        postId={post.id}
        comments={comments}
        authors={commentAuthors}
        canComment={canComment}
        editableComments={editableComments}
        deletableComments={deletableComments}
        canReport={canReport}
        renderContent={markdownEnabled ? renderMarkdown : undefined}
        EditorComponent={markdownEnabled ? MarkdownEditor : undefined}
        csrfToken={root?.csrf}
      />
    </div>
  );
}
