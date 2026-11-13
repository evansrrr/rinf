/**
 * A like on a post. The composite primary key `(post_id, user_id)` makes each
 * like idempotent: a user can like a post at most once.
 */
export interface PostLike {
  post_id: string;
  user_id: string;
  created_at: number;
}

/** A bookmark, marking a post for later reading. One per user per post. */
export interface PostBookmark {
  post_id: string;
  user_id: string;
  created_at: number;
}

/** A subscription, watching a post so the reader can track its discussion. */
export interface PostSubscription {
  post_id: string;
  user_id: string;
  created_at: number;
}

/**
 * Aggregated engagement for a single post as seen by a specific viewer.
 * `likeCount` is public; the three booleans reflect the viewer's own state
 * (all false when there is no signed-in viewer).
 */
export interface PostEngagement {
  likeCount: number;
  liked: boolean;
  bookmarked: boolean;
  subscribed: boolean;
}
