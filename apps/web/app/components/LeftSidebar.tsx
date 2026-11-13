import { NavLink } from "react-router";

function linkClass({ isActive }: { isActive: boolean }) {
  return `block rounded-md px-3 py-2 text-sm transition-colors ${
    isActive
      ? "bg-muted font-semibold text-ink"
      : "text-ink-soft hover:bg-muted hover:text-ink"
  }`;
}

export function LeftSidebar() {
  return (
    <nav className="sticky top-20 space-y-1">
      <NavLink to="/" end className={linkClass}>
        Home
      </NavLink>
      <NavLink to="/posts/new" end className={linkClass}>
        New post
      </NavLink>
      <NavLink to="/bookmarks" end className={linkClass}>
        Bookmarks
      </NavLink>
      <NavLink to="/subscriptions" end className={linkClass}>
        Subscriptions
      </NavLink>
    </nav>
  );
}
