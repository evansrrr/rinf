import { Form, Link, useRouteLoaderData } from "react-router";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useT } from "@rinf/i18n";
import { Avatar } from "@rinf/ui";
import type { AuthSettings, PublicUser } from "../types";

export interface UserNavProps {
  user: PublicUser | null;
  settings: AuthSettings;
  isAdmin?: boolean;
  /** Holds the moderation permission; shows the moderation queue entry. */
  canModerate?: boolean;
}

function MenuLink({
  to,
  onClick,
  children,
}: {
  to: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className="block rounded-md px-3 py-2 text-sm text-ink transition-colors hover:bg-muted"
    >
      {children}
    </Link>
  );
}

export function UserNav({ user, settings, isAdmin = false, canModerate = false }: UserNavProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const root = useRouteLoaderData<{ csrf?: string }>("root");

  // Close on outside click and Escape.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!settings.enabled) {
    return null;
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          to="/login"
          className="text-sm font-medium text-ink-soft transition-colors hover:text-primary"
        >
          {t("common.signIn")}
        </Link>
        <Link
          to="/register"
          className="rounded-md border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-white"
        >
          {t("common.createAccount")}
        </Link>
      </div>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={t("common.accountMenu")}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-full transition-opacity hover:opacity-80"
      >
        <Avatar name={user.displayName} src={user.avatarUrl ?? undefined} size="sm" />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
          <div className="bg-primary-soft px-4 py-3">
            <p className="truncate text-sm font-semibold text-ink">{user.displayName}</p>
            <p className="truncate text-xs text-ink-soft">@{user.username}</p>
          </div>

          <nav className="p-1.5">
            <MenuLink to="/posts/new" onClick={() => setOpen(false)}>
              {t("common.createPost")}
            </MenuLink>
            {settings.profile.userPage && (
              <MenuLink to={`/users/${user.username}`} onClick={() => setOpen(false)}>
                {t("common.profile")}
              </MenuLink>
            )}
            <MenuLink to="/bookmarks" onClick={() => setOpen(false)}>
              {t("common.bookmarks")}
            </MenuLink>
            <MenuLink to="/subscriptions" onClick={() => setOpen(false)}>
              {t("common.subscriptions")}
            </MenuLink>
            {canModerate && (
              <MenuLink to="/moderation" onClick={() => setOpen(false)}>
                {t("admin.nav.moderation")}
              </MenuLink>
            )}
            {isAdmin && (
              <MenuLink to="/admin" onClick={() => setOpen(false)}>
                {t("common.dashboard")}
              </MenuLink>
            )}
            <MenuLink to="/settings/profile" onClick={() => setOpen(false)}>
              {t("common.settings")}
            </MenuLink>
          </nav>

          <div className="border-t border-border p-1.5">
            <Form method="post" action="/logout">
              {root?.csrf ? <input type="hidden" name="csrf" value={root.csrf} /> : null}
              <button
                type="submit"
                className="block w-full rounded-md px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-muted"
              >
                {t("common.signOut")}
              </button>
            </Form>
          </div>
        </div>
      )}
    </div>
  );
}
