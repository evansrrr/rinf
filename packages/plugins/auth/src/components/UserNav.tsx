import { Form, Link } from "react-router";
import { Avatar, Button } from "@rinf/ui";
import type { AuthSettings, PublicUser } from "../types";

export interface UserNavProps {
  user: PublicUser | null;
  settings: AuthSettings;
}

export function UserNav({ user, settings }: UserNavProps) {
  if (!settings.enabled) {
    return null;
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          to="/login"
          className="text-sm font-medium text-neutral-700 transition-colors hover:text-primary"
        >
          Log in
        </Link>
        <Link
          to="/register"
          className="rounded-md bg-primary-soft px-4 py-1.5 text-sm font-medium text-primary-ink transition-colors hover:bg-primary hover:text-white"
        >
          Create account
        </Link>
      </div>
    );
  }

  const avatar = (
    <span className="flex items-center gap-2">
      <Avatar name={user.displayName} src={user.avatarUrl ?? undefined} size="sm" />
      <span className="hidden text-sm font-medium text-neutral-800 sm:inline">
        {user.displayName}
      </span>
    </span>
  );

  return (
    <div className="flex items-center gap-2">
      {settings.profile.userPage ? (
        <Link to={`/users/${user.username}`} className="transition-opacity hover:opacity-80">
          {avatar}
        </Link>
      ) : (
        avatar
      )}
      <Link
        to="/settings/profile"
        className="hidden text-sm font-medium text-neutral-700 transition-colors hover:text-primary sm:inline"
      >
        Edit profile
      </Link>
      <Form method="post" action="/logout">
        <Button type="submit" variant="ghost" size="sm">
          Log out
        </Button>
      </Form>
    </div>
  );
}
