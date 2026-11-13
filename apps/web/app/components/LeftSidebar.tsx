import { Link } from "react-router";

export function LeftSidebar() {
  return (
    <nav className="sticky top-20 space-y-1">
      <Link
        to="/"
        className="block rounded-md bg-muted px-3 py-2 text-sm font-semibold text-ink"
      >
        Home
      </Link>
      <Link
        to="/posts/new"
        className="block rounded-md px-3 py-2 text-sm text-ink-soft transition-colors hover:bg-muted hover:text-ink"
      >
        New post
      </Link>
      <Link
        to="/bookmarks"
        className="block rounded-md px-3 py-2 text-sm text-ink-soft transition-colors hover:bg-muted hover:text-ink"
      >
        Bookmarks
      </Link>
      <Link
        to="/subscriptions"
        className="block rounded-md px-3 py-2 text-sm text-ink-soft transition-colors hover:bg-muted hover:text-ink"
      >
        Subscriptions
      </Link>
    </nav>
  );
}
