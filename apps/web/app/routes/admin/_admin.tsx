import { NavLink, Outlet, redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { currentUser, superAdmin } from "../../plugins.server";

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
  { to: "/admin/settings", label: "Settings" },
];

export default function AdminLayout() {
  const { user } = useLoaderData<typeof loader>();

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold text-neutral-900">Admin</h1>
      <p className="mt-1 text-sm text-neutral-600">Signed in as @{user.username}</p>

      <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-neutral-200">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={({ isActive }) =>
              `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-neutral-600 hover:text-neutral-900"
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
