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

      <div className="pt-4">
        <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">
          Coming soon
        </p>
        <span className="block rounded-md px-3 py-2 text-sm text-ink-faint">Tags</span>
        <span className="block rounded-md px-3 py-2 text-sm text-ink-faint">Reading list</span>
      </div>
    </nav>
  );
}
