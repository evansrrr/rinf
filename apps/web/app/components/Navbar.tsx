import { Link } from "react-router";
import { UserNav, type AuthSettings, type PublicUser } from "@rinf/plugin-auth";

export interface NavbarProps {
  user: PublicUser | null;
  settings: AuthSettings;
  isAdmin?: boolean;
}

export function Navbar({ user, settings, isAdmin = false }: NavbarProps) {
  return (
    <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-4 px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-sm font-bold text-white">
            r
          </span>
          <span className="text-lg font-bold tracking-tight text-neutral-900">rinf</span>
        </Link>

        <form
          action="/search"
          method="get"
          role="search"
          className="hidden min-w-0 flex-1 justify-center md:flex"
        >
          <input
            type="search"
            name="q"
            placeholder="Search..."
            aria-label="Search"
            className="h-9 w-full max-w-md rounded-md border border-neutral-300 px-3 text-sm placeholder:text-neutral-400 focus:border-primary focus:outline-none"
          />
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-3">
          {isAdmin && (
            <Link
              to="/admin"
              className="text-sm font-medium text-neutral-700 transition-colors hover:text-primary"
            >
              Admin
            </Link>
          )}
          <Link
            to="/posts/new"
            className="rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
          >
            Create Post
          </Link>
          <UserNav user={user} settings={settings} />
        </div>
      </div>
    </header>
  );
}
