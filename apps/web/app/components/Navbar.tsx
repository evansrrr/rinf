import { Link } from "react-router";
import { UserNav, type AuthSettings, type PublicUser } from "@rinf/plugin-auth";

export interface NavbarProps {
  user: PublicUser | null;
  settings: AuthSettings;
  isAdmin?: boolean;
}

export function Navbar({ user, settings, isAdmin = false }: NavbarProps) {
  return (
    <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-4 px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-sm font-bold text-white">
            r
          </span>
          <span className="text-lg font-bold tracking-tight text-neutral-900 dark:text-neutral-100">rinf</span>
        </Link>

        <form
          action="/search"
          method="get"
          role="search"
          className="hidden min-w-0 flex-1 justify-center md:flex"
        >
          <div className="relative w-full max-w-md">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              name="q"
              placeholder="Search..."
              aria-label="Search"
              className="h-9 w-full rounded-md border border-neutral-300 pl-9 pr-3 text-sm placeholder:text-neutral-400 focus:border-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {isAdmin && (
            <Link
              to="/admin"
              className="text-sm font-medium text-neutral-700 transition-colors hover:text-primary dark:text-neutral-300"
            >
              Admin
            </Link>
          )}

          <button
            type="button"
            aria-label="Messages"
            title="Messages"
            className="flex h-9 w-9 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </button>

          <Link
            to="/posts/new"
            className="rounded-md border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-white"
          >
            Create Post
          </Link>

          <UserNav user={user} settings={settings} />
        </div>
      </div>
    </header>
  );
}
