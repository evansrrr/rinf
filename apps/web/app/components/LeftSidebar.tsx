import { NavLink } from "react-router";
import { useT } from "@rinf/i18n";

function linkClass({ isActive }: { isActive: boolean }) {
  return `block rounded-md px-3 py-2 text-sm transition-colors ${
    isActive
      ? "bg-muted font-semibold text-ink"
      : "text-ink-soft hover:bg-muted hover:text-ink"
  }`;
}

export function LeftSidebar() {
  const t = useT();

  return (
    <nav className="sticky top-20 space-y-1">
      <NavLink to="/" end className={linkClass}>
        {t("common.home")}
      </NavLink>
      <NavLink to="/posts/new" end className={linkClass}>
        {t("common.newPost")}
      </NavLink>
      <NavLink to="/bookmarks" end className={linkClass}>
        {t("common.bookmarks")}
      </NavLink>
      <NavLink to="/subscriptions" end className={linkClass}>
        {t("common.subscriptions")}
      </NavLink>
    </nav>
  );
}
