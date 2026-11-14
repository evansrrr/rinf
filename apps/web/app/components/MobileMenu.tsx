import { Form, Link, NavLink, useLocation, useRouteLoaderData } from "react-router";
import { useEffect, useState } from "react";
import { useT } from "@rinf/i18n";
import type { AuthSettings, PublicUser } from "@rinf/plugin-auth";
import { LocaleSwitcher } from "./LocaleSwitcher";

export interface MobileMenuProps {
  user: PublicUser | null;
  settings: AuthSettings;
  isAdmin?: boolean;
  /** Holds the moderation permission; shows the moderation queue entry. */
  canModerate?: boolean;
  unreadCount?: number;
}

function itemClass({ isActive }: { isActive: boolean }) {
  return `block rounded-md px-3 py-2.5 text-sm transition-colors ${
    isActive ? "bg-muted font-semibold text-ink" : "text-ink-soft hover:bg-muted hover:text-ink"
  }`;
}

/**
 * Off-canvas navigation for screens below `lg`, where both sidebars are hidden.
 * Everything reachable from the desktop chrome is reachable from here — search,
 * the feed links, account links and the language switch — so a phone user is not
 * limited to the avatar dropdown.
 */
export function MobileMenu({
  user,
  settings,
  isAdmin = false,
  canModerate = false,
  unreadCount = 0,
}: MobileMenuProps) {
  const t = useT();
  const location = useLocation();
  const root = useRouteLoaderData<{ csrf?: string }>("root");
  const [open, setOpen] = useState(false);

  // A navigation should always close the drawer, including back/forward.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  // Escape closes; while open the page behind must not scroll.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? t("common.closeMenu") : t("common.openMenu")}
        aria-expanded={open}
        aria-controls="rinf-mobile-menu"
        className="flex h-9 w-9 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-muted hover:text-ink"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="h-5 w-5"
        >
          {open ? (
            <>
              <path d="m18 6-12 12" />
              <path d="m6 6 12 12" />
            </>
          ) : (
            <>
              <path d="M3 6h18" />
              <path d="M3 12h18" />
              <path d="M3 18h18" />
            </>
          )}
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-40" id="rinf-mobile-menu">
          <button
            type="button"
            aria-label={t("common.closeMenu")}
            onClick={() => setOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-black/40"
          />

          <nav className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col overflow-y-auto border-r border-border bg-surface p-4 shadow-xl">
            <form action="/search" method="get" role="search" className="mb-3">
              <label className="sr-only" htmlFor="mobile-search">
                {t("common.search")}
              </label>
              <input
                id="mobile-search"
                type="search"
                name="q"
                placeholder={t("common.searchPlaceholder")}
                className="h-9 w-full rounded-md border border-border-strong px-3 text-sm placeholder:text-ink-faint focus:border-primary focus:outline-none"
              />
            </form>

            <div className="space-y-1">
              <NavLink to="/" end className={itemClass}>
                {t("common.home")}
              </NavLink>
              <NavLink to="/posts/new" className={itemClass}>
                {t("common.newPost")}
              </NavLink>
              {user && (
                <>
                  <NavLink to="/bookmarks" className={itemClass}>
                    {t("common.bookmarks")}
                  </NavLink>
                  <NavLink to="/subscriptions" className={itemClass}>
                    {t("common.subscriptions")}
                  </NavLink>
                  <NavLink to="/notifications" className={itemClass}>
                    {t("common.notifications")}
                    {unreadCount > 0 && (
                      <span className="ml-2 rounded-full bg-danger px-1.5 py-0.5 text-xs font-semibold text-white">
                        {unreadCount}
                      </span>
                    )}
                  </NavLink>
                  {settings.profile.userPage && (
                    <NavLink to={`/users/${user.username}`} className={itemClass}>
                      {t("common.profile")}
                    </NavLink>
                  )}
                  {canModerate && (
                    <NavLink to="/moderation" end className={itemClass}>
                      {t("admin.nav.moderation")}
                    </NavLink>
                  )}
                  {isAdmin && (
                    <NavLink to="/admin" end className={itemClass}>
                      {t("common.dashboard")}
                    </NavLink>
                  )}
                  <NavLink to="/settings/profile" className={itemClass}>
                    {t("common.settings")}
                  </NavLink>
                </>
              )}
            </div>

            <div className="mt-auto space-y-3 pt-4">
              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="text-xs font-medium uppercase tracking-wide text-ink-faint">
                  {t("common.language")}
                </span>
                <LocaleSwitcher />
              </div>

              {user ? (
                <Form method="post" action="/logout">
                  {root?.csrf ? <input type="hidden" name="csrf" value={root.csrf} /> : null}
                  <button
                    type="submit"
                    className="w-full rounded-md border border-border-strong px-3 py-2 text-sm text-ink-soft transition-colors hover:border-danger hover:text-danger"
                  >
                    {t("common.signOut")}
                  </button>
                </Form>
              ) : (
                settings.enabled && (
                  <div className="flex gap-2">
                    <Link
                      to="/login"
                      className="flex-1 rounded-md border border-border-strong px-3 py-2 text-center text-sm font-medium text-ink-soft transition-colors hover:border-primary hover:text-primary"
                    >
                      {t("common.signIn")}
                    </Link>
                    <Link
                      to="/register"
                      className="flex-1 rounded-md bg-primary px-3 py-2 text-center text-sm font-medium text-white transition-colors hover:bg-primary-hover"
                    >
                      {t("common.createAccount")}
                    </Link>
                  </div>
                )
              )}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
