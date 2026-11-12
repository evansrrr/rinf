import { useState, type ComponentType } from "react";
import { Avatar, Button, timeAgo } from "@rinf/ui";
import type { Comment } from "../types";

export interface CommentAuthor {
  name: string;
  avatarUrl: string | null;
}

/** Props for the comment input editor (satisfied by both a native textarea and a markdown editor). */
export interface CommentEditorProps {
  name: string;
  rows?: number;
  placeholder?: string;
  required?: boolean;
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
  /**
   * Optional renderer for comment bodies. When provided it returns sanitized
   * HTML (e.g. `renderMarkdown`); otherwise comment text is rendered verbatim.
   */
  renderContent?: (text: string) => string;
  /** Optional editor component for the comment/reply input (e.g. a markdown editor). */
  EditorComponent?: ComponentType<CommentEditorProps>;
}

function CommentBody({
  comment,
  author,
  canEdit,
  canDelete,
  canReport,
  renderContent,
}: {
  comment: Comment;
  author: CommentAuthor | undefined;
  canEdit?: boolean;
  canDelete?: boolean;
  canReport?: boolean;
  renderContent?: (text: string) => string;
}) {
  const name = author?.name ?? "Anonymous";

  return (
    <div>
      <div className="flex items-center gap-2">
        <Avatar name={name} src={author?.avatarUrl ?? undefined} size="sm" />
        <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{name}</span>
        <span className="text-xs text-neutral-300 dark:text-neutral-600 dark:text-neutral-400">·</span>
        <time className="text-xs text-neutral-500 dark:text-neutral-400 dark:text-neutral-500">{timeAgo(comment.created_at)}</time>

        {(canEdit || canDelete || canReport) && (
          <span className="ml-auto flex items-center gap-3">
            {canReport && (
              <a
                href={`/report?type=comment&id=${comment.id}`}
                className="text-xs text-neutral-400 dark:text-neutral-500 transition-colors hover:text-primary"
              >
                Report
              </a>
            )}
            {canEdit && (
              <a
                href={`/comments/${comment.id}/edit`}
                className="text-xs text-neutral-400 dark:text-neutral-500 transition-colors hover:text-primary"
              >
                Edit
              </a>
            )}
            {canDelete && (
              <form method="post" action={`/comments/${comment.id}/delete`}>
                <button
                  type="submit"
                  className="text-xs text-neutral-400 dark:text-neutral-500 transition-colors hover:text-red-600"
                >
                  Delete
                </button>
              </form>
            )}
          </span>
        )}
      </div>
      {renderContent ? (
        <div
          className="markdown-body mt-2 text-sm leading-relaxed text-neutral-800 dark:text-neutral-200"
          dangerouslySetInnerHTML={{ __html: renderContent(comment.content) }}
        />
      ) : (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
          {comment.content}
        </p>
      )}
    </div>
  );
}

const textareaClass =
  "w-full rounded-md border border-neutral-300 dark:border-neutral-700 px-3 py-2.5 placeholder:text-neutral-400 dark:text-neutral-500 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

function DefaultCommentEditor({ name, rows, placeholder, required }: CommentEditorProps) {
  return (
    <textarea
      name={name}
      required={required}
      rows={rows}
      placeholder={placeholder}
      className={textareaClass}
    />
  );
}

export function CommentSection({
  postId,
  comments,
  authors,
  canComment,
  editableComments = {},
  deletableComments = {},
  canReport = false,
  renderContent,
  EditorComponent,
}: CommentSectionProps) {
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const Editor = EditorComponent ?? DefaultCommentEditor;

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
      <h2 className="text-lg font-semibold text-neutral-800 dark:text-neutral-200">Comments ({comments.length})</h2>

      {canComment ? (
        <form method="post" action={`/posts/${postId}/comments`} className="mt-4 space-y-3">
          <Editor name="content" required rows={3} placeholder="Add a comment..." />
          <Button type="submit">Post comment</Button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-400">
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
            <div key={comment.id} className="border-t border-neutral-100 dark:border-neutral-800 pt-4">
              <CommentBody
                comment={comment}
                author={author}
                canEdit={editableComments[comment.id]}
                canDelete={deletableComments[comment.id]}
                canReport={canReport}
                renderContent={renderContent}
              />

              {canComment && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => setReplyingTo(replyingTo === comment.id ? null : comment.id)}
                    className="text-sm text-neutral-500 dark:text-neutral-400 dark:text-neutral-500 transition-colors hover:text-primary"
                  >
                    {replyingTo === comment.id ? "Cancel" : "Reply"}
                  </button>
                </div>
              )}

              {replyingTo === comment.id && (
                <form method="post" action={`/posts/${postId}/comments`} className="mt-3 space-y-3">
                  <input type="hidden" name="parent_id" value={comment.id} />
                  <Editor name="content" required rows={2} placeholder="Write a reply..." />
                  <Button type="submit" size="sm">
                    Reply
                  </Button>
                </form>
              )}

              {replies.length > 0 && (
                <div className="mt-3 space-y-4 border-l-2 border-neutral-100 dark:border-neutral-800 pl-4">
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
                        renderContent={renderContent}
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
