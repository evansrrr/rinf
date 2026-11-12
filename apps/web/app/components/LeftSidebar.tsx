import { Link } from "react-router";

export function LeftSidebar() {
  return (
    <nav className="sticky top-20 space-y-1">
      <Link
        to="/"
        className="block rounded-md bg-neutral-100 px-3 py-2 text-sm font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
      >
        Home
      </Link>
      <Link
        to="/posts/new"
        className="block rounded-md px-3 py-2 text-sm text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
      >
        New post
      </Link>

      <div className="pt-4">
        <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
          Coming soon
        </p>
        <span className="block rounded-md px-3 py-2 text-sm text-neutral-400 dark:text-neutral-500">Tags</span>
        <span className="block rounded-md px-3 py-2 text-sm text-neutral-400 dark:text-neutral-500">Reading list</span>
      </div>
    </nav>
  );
}
