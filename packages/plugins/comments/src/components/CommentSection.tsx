import { useState } from "react";
import { Avatar, Button, timeAgo } from "@rinf/ui";
import type { Comment } from "../types";

export interface CommentAuthor {
  name: string;
  avatarUrl: string | null;
}

export interface CommentSectionProps {
  postId: string;
  comments: Comment[];
  authors: Record<string, CommentAuthor>;
  canComment: boolean;
  /** Which comments the viewer is allowed to edit (comment id -> allowed). */
  editableComments?: Record<string, boolean>;
  /** Which comments the viewer is allowed to delete (comment id -> allowed). */
  deletableComments?: Record<string, boolean>;
  /** Whether the viewer can report comments. */
  canReport?: boolean;
}

function CommentBody({
  comment,
  author,
  canEdit,
  canDelete,
  canReport,
}: {
  comment: Comment;
  author: CommentAuthor | undefined;
  canEdit?: boolean;
  canDelete?: boolean;
  canReport?: boolean;
}) {
  const name = author?.name ?? "Anonymous";

  return (
    <div>
      <div className="flex items-center gap-2">
        <Avatar name={name} src={author?.avatarUrl ?? undefined} size="sm" />
        <span className="text-sm font-medium text-neutral-800">{name}</span>
        <span className="text-xs text-neutral-300">·</span>
        <time className="text-xs text-neutral-500">{timeAgo(comment.created_at)}</time>

        {(canEdit || canDelete || canReport) && (
          <span className="ml-auto flex items-center gap-3">
            {canReport && (
              <a
                href={`/report?type=comment&id=${comment.id}`}
                className="text-xs text-neutral-400 transition-colors hover:text-primary"
              >
                Report
              </a>
            )}
            {canEdit && (
              <a
                href={`/comments/${comment.id}/edit`}
                className="text-xs text-neutral-400 transition-colors hover:text-primary"
              >
                Edit
              </a>
            )}
            {canDelete && (
              <form method="post" action={`/comments/${comment.id}/delete`}>
                <button
                  type="submit"
                  className="text-xs text-neutral-400 transition-colors hover:text-red-600"
                >
                  Delete
                </button>
              </form>
            )}
          </span>
        )}
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-neutral-800">
        {comment.content}
      </p>
    </div>
  );
}

const textareaClass =
  "w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

export function CommentSection({
  postId,
  comments,
  authors,
  canComment,
  editableComments = {},
  deletableComments = {},
  canReport = false,
}: CommentSectionProps) {
  const [replyingTo, setReplyingTo] = useState<string | null>(null);

  const topLevel = comments.filter((comment) => !comment.parent_id);
  const repliesByParent = new Map<string, Comment[]>();
  for (const comment of comments) {
    if (comment.parent_id) {
      const list = repliesByParent.get(comment.parent_id) ?? [];
      list.push(comment);
      repliesByParent.set(comment.parent_id, list);
    }
  }

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-neutral-800">Comments ({comments.length})</h2>

      {canComment ? (
        <form method="post" action={`/posts/${postId}/comments`} className="mt-4 space-y-3">
          <textarea name="content" required rows={3} placeholder="Add a comment..." className={textareaClass} />
          <Button type="submit">Post comment</Button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-neutral-600">
          <a href="/login" className="font-medium text-primary hover:underline">
            Log in
          </a>{" "}
          to join the discussion.
        </p>
      )}

      <div className="mt-6 space-y-6">
        {topLevel.map((comment) => {
          const author = comment.author_id ? authors[comment.author_id] : undefined;
          const replies = repliesByParent.get(comment.id) ?? [];

          return (
            <div key={comment.id} className="border-t border-neutral-100 pt-4">
              <CommentBody
                comment={comment}
                author={author}
                canEdit={editableComments[comment.id]}
                canDelete={deletableComments[comment.id]}
                canReport={canReport}
              />

              {canComment && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => setReplyingTo(replyingTo === comment.id ? null : comment.id)}
                    className="text-sm text-neutral-500 transition-colors hover:text-primary"
                  >
                    {replyingTo === comment.id ? "Cancel" : "Reply"}
                  </button>
                </div>
              )}

              {replyingTo === comment.id && (
                <form method="post" action={`/posts/${postId}/comments`} className="mt-3 space-y-3">
                  <input type="hidden" name="parent_id" value={comment.id} />
                  <textarea name="content" required rows={2} placeholder="Write a reply..." className={textareaClass} />
                  <Button type="submit" size="sm">
                    Reply
                  </Button>
                </form>
              )}

              {replies.length > 0 && (
                <div className="mt-3 space-y-4 border-l-2 border-neutral-100 pl-4">
                  {replies.map((reply) => {
                    const replyAuthor = reply.author_id ? authors[reply.author_id] : undefined;
                    return (
                      <CommentBody
                        key={reply.id}
                        comment={reply}
                        author={replyAuthor}
                        canEdit={editableComments[reply.id]}
                        canDelete={deletableComments[reply.id]}
                        canReport={canReport}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
