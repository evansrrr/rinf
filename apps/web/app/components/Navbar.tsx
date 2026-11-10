import { Link } from "react-router";
import { Avatar } from "@rinf/ui";

export function Navbar() {
  return (
    <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-4 px-4">
        <Link to="/" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded bg-primary text-sm font-bold text-white">
            r
          </span>
          <span className="text-lg font-bold tracking-tight text-neutral-900">rinf</span>
        </Link>

        <div className="ml-auto flex items-center gap-3">
          <Link
            to="/posts/new"
            className="rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
          >
            Create Post
          </Link>
          <Avatar name="Anonymous" size="sm" />
        </div>
      </div>
    </header>
  );
}
