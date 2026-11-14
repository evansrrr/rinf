import { Link } from "react-router";
import { useT } from "@rinf/i18n";
import { UserNav, type AuthSettings, type PublicUser } from "@rinf/plugin-auth";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { MobileMenu } from "./MobileMenu";

export interface NavbarProps {
  user: PublicUser | null;
  settings: AuthSettings;
  isAdmin?: boolean;
  canModerate?: boolean;
  unreadCount?: number;
}

export function Navbar({
  user,
  settings,
  isAdmin = false,
  canModerate = false,
  unreadCount = 0,
}: NavbarProps) {
  const t = useT();

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-3 px-4 sm:gap-4">
        <MobileMenu
          user={user}
          settings={settings}
          isAdmin={isAdmin}
          canModerate={canModerate}
          unreadCount={unreadCount}
        />

        <Link to="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-sm font-bold text-white">
            r
          </span>
          <span className="text-lg font-bold tracking-tight text-ink">rinf</span>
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
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              name="q"
              placeholder={t("common.searchPlaceholder")}
              aria-label={t("common.search")}
              className="h-9 w-full rounded-md border border-border-strong pl-9 pr-3 text-sm placeholder:text-ink-faint focus:border-primary focus:outline-none"
            />
          </div>
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {user && (
            <Link
              to="/notifications"
              aria-label={
                unreadCount > 0
                  ? t("common.notificationsUnread", { count: unreadCount })
                  : t("common.notifications")
              }
              title={t("common.notifications")}
              className="relative flex h-9 w-9 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-muted hover:text-ink"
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
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-2.5 w-2.5 rounded-full bg-danger" />
              )}
            </Link>
          )}

          <LocaleSwitcher className="hidden sm:flex" />

          <Link
            to="/posts/new"
            className="hidden whitespace-nowrap rounded-md border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-white sm:block"
          >
            {t("common.createPost")}
          </Link>

          <UserNav
            user={user}
            settings={settings}
            isAdmin={isAdmin}
            canModerate={canModerate}
          />
        </div>
      </div>
    </header>
  );
}
