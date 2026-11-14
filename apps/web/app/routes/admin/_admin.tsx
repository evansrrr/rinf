import { NavLink, Outlet, redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useT } from "@rinf/i18n";
import type { MessageKey } from "@rinf/i18n";
import { RouteError } from "../../components/RouteError";
import { pageMeta } from "../../lib/meta";
import { currentUser, superAdmin } from "../../plugins.server";

export const meta = pageMeta("admin.title", "admin.description");

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  if (!(await superAdmin(db, user.id))) {
    throw new Response("Forbidden", { status: 403 });
  }
  return { user };
}

const LINKS: Array<{ to: string; labelKey: MessageKey; end?: boolean }> = [
  { to: "/admin", labelKey: "admin.nav.dashboard", end: true },
  { to: "/admin/roles", labelKey: "admin.nav.roles" },
  { to: "/admin/users", labelKey: "admin.nav.users" },
  { to: "/moderation", labelKey: "admin.nav.moderation" },
  { to: "/moderation/reports", labelKey: "admin.nav.reports" },
  { to: "/moderation/appeals", labelKey: "admin.nav.appeals" },
  { to: "/admin/settings", labelKey: "admin.nav.settings" },
];

export default function AdminLayout() {
  const { user } = useLoaderData<typeof loader>();
  const t = useT();

  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">{t("admin.title")}</h1>
      <p className="mt-1 text-sm text-ink-soft">{t("admin.signedInAs", { username: user.username })}</p>

      <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-border">
        {LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={({ isActive }) =>
              `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-ink-soft hover:text-ink"
              }`
            }
          >
            {t(link.labelKey)}
          </NavLink>
        ))}
      </nav>

      <div className="mt-6">
        <Outlet />
      </div>
    </main>
  );
}

/** A non-admin hitting /admin gets a 403 here rather than a bare error page. */
export function ErrorBoundary() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-16">
      <RouteError />
    </main>
  );
}
