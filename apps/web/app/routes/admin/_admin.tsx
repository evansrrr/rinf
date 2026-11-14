import { NavLink, Outlet, redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { RouteError } from "../../components/RouteError";
import { pageMeta } from "../../lib/meta";
import { currentUser, superAdmin } from "../../plugins.server";

export const meta = pageMeta("Admin", "Site administration and moderation.");

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  if (!(await superAdmin(db, user.id))) {
    throw new Response("Forbidden", { status: 403 });
  }
  return { user };
}

const links = [
  { to: "/admin", label: "Dashboard", end: true },
  { to: "/admin/roles", label: "Roles" },
  { to: "/admin/users", label: "Users" },
  { to: "/moderation", label: "Moderation" },
  { to: "/moderation/reports", label: "Reports" },
  { to: "/moderation/appeals", label: "Appeals" },
  { to: "/admin/settings", label: "Settings" },
];

export default function AdminLayout() {
  const { user } = useLoaderData<typeof loader>();

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Admin</h1>
      <p className="mt-1 text-sm text-ink-soft">Signed in as @{user.username}</p>

      <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-border">
        {links.map((link) => (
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
            {link.label}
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
    <main className="mx-auto max-w-5xl px-4 py-16">
      <RouteError />
    </main>
  );
}
