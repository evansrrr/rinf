import { CsrfField } from "./CsrfField";
import { Form } from "react-router";
import type { PostEngagement } from "@rinf/plugin-engagement";

type Intent = "like" | "bookmark" | "subscribe";

function ActionIcon({ intent, active }: { intent: Intent; active: boolean }) {
  const fill = active ? "currentColor" : "none";
  if (intent === "like") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill={fill}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z" />
      </svg>
    );
  }
  if (intent === "bookmark") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill={fill}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function ActionButton({
  postId,
  intent,
  active,
  children,
}: {
  postId: string;
  intent: Intent;
  active: boolean;
  children: string;
}) {
  return (
    <Form method="post" action={`/posts/${postId}/engage`}>
      <CsrfField />
      <input type="hidden" name="intent" value={intent} />
      <button
        type="submit"
        aria-pressed={active}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
          active
            ? "bg-primary-soft text-primary-ink"
            : "text-ink-muted hover:bg-muted hover:text-ink"
        }`}
      >
        <ActionIcon intent={intent} active={active} />
        {children}
      </button>
    </Form>
  );
}

export function PostActions({
  postId,
  engagement,
  isOwnPost = false,
}: {
  postId: string;
  engagement: PostEngagement;
  isOwnPost?: boolean;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-5">
      <ActionButton postId={postId} intent="like" active={engagement.liked}>
        {engagement.likeCount > 0 ? String(engagement.likeCount) : "Like"}
      </ActionButton>
      <ActionButton postId={postId} intent="bookmark" active={engagement.bookmarked}>
        {engagement.bookmarked ? "Bookmarked" : "Bookmark"}
      </ActionButton>
      {isOwnPost ? (
        <span
          aria-disabled="true"
          title="You can't subscribe to your own post"
          className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-ink-faint"
        >
          <ActionIcon intent="subscribe" active={false} />
          Subscribe
        </span>
      ) : (
        <ActionButton postId={postId} intent="subscribe" active={engagement.subscribed}>
          {engagement.subscribed ? "Subscribed" : "Subscribe"}
        </ActionButton>
      )}
    </div>
  );
}
