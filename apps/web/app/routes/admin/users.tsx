import { redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import {
  adminAssignRole,
  adminListRoles,
  adminListUsers,
  adminUserRoleIds,
  userByUsername,
} from "../../plugins.server";
import { requireSuperAdmin } from "./guards.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireSuperAdmin(db, request);

  const q = new URL(request.url).searchParams.get("q") ?? "";
  const users = await adminListUsers(db, q || undefined);
  const roles = await adminListRoles(db);

  const userRoleIds: Record<string, string[]> = {};
  for (const user of users) {
    userRoleIds[user.id] = await adminUserRoleIds(db, user.id);
  }

  return { users, roles, userRoleIds, q };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireSuperAdmin(db, request);

  const formData = await request.formData();
  const username = String(formData.get("username") ?? "").trim();
  const roleId = String(formData.get("role_id") ?? "");
  const intent = String(formData.get("intent") ?? "");

  const user = await userByUsername(db, username);
  if (user && roleId) {
    if (intent === "assign") await adminAssignRole(db, user.id, roleId);
  }

  const q = new URL(request.url).searchParams.get("q") ?? "";
  return redirect(`/admin/users?q=${encodeURIComponent(q)}`);
}

export default function Users() {
  const { users, roles, userRoleIds, q } = useLoaderData<typeof loader>();
  const roleName = new Map(roles.map((role) => [role.id, role.name]));

  return (
    <section>
      <h2 className="text-lg font-semibold text-neutral-800">Users</h2>

      <form method="get" className="mt-4 max-w-md">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search by username…"
          className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </form>

      <ul className="mt-4 divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
        {users.map((user) => (
          <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-medium text-neutral-800">
                {user.display_name ?? user.username}
                <span className="text-neutral-500">@{user.username}</span>
                {Boolean(user.is_super_admin) && (
                  <span className="rounded bg-neutral-900 px-1.5 py-0.5 text-xs text-white">
                    super admin
                  </span>
                )}
              </p>
              <p className="text-xs text-neutral-500">
                {userRoleIds[user.id]?.length
                  ? userRoleIds[user.id].map((id) => roleName.get(id) ?? id).join(", ")
                  : "No roles"}
              </p>
            </div>

            <form method="post" className="flex items-center gap-2">
              <input type="hidden" name="username" value={user.username} />
              <select
                name="role_id"
                className="rounded-md border border-neutral-300 px-2 py-1.5 text-sm focus:border-primary focus:outline-none"
              >
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
              <Button type="submit" name="intent" value="assign" size="sm" variant="secondary">
                Assign
              </Button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
