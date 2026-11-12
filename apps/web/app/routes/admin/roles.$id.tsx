import { redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import {
  PERMISSION_CATEGORIES,
  PERMISSION_LIST,
  type PermissionCategory,
} from "@rinf/plugin-admin";
import {
  adminAssignRole,
  adminGetRole,
  adminRemoveRole,
  adminRenameRole,
  adminRoleMemberIds,
  adminSetRolePermissions,
  userByUsername,
  usersById,
} from "../../plugins.server";
import { requireSuperAdmin } from "./guards.server";

const CATEGORY_LABELS: Record<PermissionCategory, string> = {
  posts: "Posts",
  comments: "Comments",
  moderation: "Moderation",
};

export async function loader({ params, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const role = await adminGetRole(db, params.id ?? "");
  if (!role) throw new Response("Not Found", { status: 404 });

  const memberIds = await adminRoleMemberIds(db, role.id);
  const members = await usersById(db, memberIds);

  return { role, memberIds, members: Object.fromEntries(members) };
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireSuperAdmin(db, request);

  const roleId = params.id ?? "";
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "rename") {
    const name = String(formData.get("name") ?? "").trim();
    const result = await adminRenameRole(db, roleId, name);
    if (!result.ok) return { error: result.error };
    return redirect(`/admin/roles/${roleId}`);
  }

  if (intent === "permissions") {
    const permissions = formData.getAll("permissions").map(String);
    await adminSetRolePermissions(db, roleId, permissions);
    return redirect(`/admin/roles/${roleId}`);
  }

  if (intent === "assign") {
    const username = String(formData.get("username") ?? "").trim();
    const user = await userByUsername(db, username);
    if (!user) return { error: "No user with that username." };
    await adminAssignRole(db, user.id, roleId);
    return redirect(`/admin/roles/${roleId}`);
  }

  if (intent === "remove_member") {
    const userId = String(formData.get("user_id") ?? "");
    if (userId) await adminRemoveRole(db, userId, roleId);
    return redirect(`/admin/roles/${roleId}`);
  }

  return redirect(`/admin/roles/${roleId}`);
}

export default function EditRole() {
  const { role, members } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const permissionSet = new Set(role.permissions);

  return (
    <section className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ink">Role: {role.name}</h2>
      </div>

      {actionData && "error" in actionData && (
        <p className="text-sm text-danger">{actionData.error}</p>
      )}

      <form method="post" className="flex max-w-md items-end gap-3">
        <input type="hidden" name="intent" value="rename" />
        <div className="flex-1">
          <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-ink-soft">
            Rename
          </label>
          <input
            id="name"
            name="name"
            required
            defaultValue={role.name}
            className="w-full rounded-md border border-border-strong px-3 py-2.5 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <Button type="submit">Rename</Button>
      </form>

      <form method="post" className="space-y-5">
        <input type="hidden" name="intent" value="permissions" />
        <h3 className="text-base font-semibold text-ink">Permissions</h3>

        {PERMISSION_CATEGORIES.map((category) => (
          <div key={category}>
            <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
              {CATEGORY_LABELS[category]}
            </h4>
            <div className="space-y-2 rounded-lg border border-border bg-surface p-4">
              {PERMISSION_LIST.filter((p) => p.category === category).map((permission) => (
                <label key={permission.id} className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    name="permissions"
                    value={permission.id}
                    defaultChecked={permissionSet.has(permission.id)}
                    className="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
                  />
                  <span className="text-sm text-ink-soft">{permission.description}</span>
                  <span className="ml-auto text-xs text-ink-faint">{permission.id}</span>
                </label>
              ))}
            </div>
          </div>
        ))}

        <Button type="submit">Save permissions</Button>
      </form>

      <div className="space-y-4">
        <h3 className="text-base font-semibold text-ink">
          Members ({Object.keys(members).length})
        </h3>

        {Object.keys(members).length === 0 ? (
          <p className="text-sm text-ink-muted">No members yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
            {Object.entries(members).map(([id, user]) => (
              <li key={id} className="flex items-center justify-between px-4 py-3">
                <span className="text-sm text-ink">
                  {user.displayName} <span className="text-ink-muted">@{user.username}</span>
                </span>
                <form method="post">
                  <input type="hidden" name="intent" value="remove_member" />
                  <input type="hidden" name="user_id" value={id} />
                  <Button type="submit" variant="ghost" size="sm">
                    Remove
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <form method="post" className="flex max-w-md items-end gap-3">
          <input type="hidden" name="intent" value="assign" />
          <div className="flex-1">
            <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-ink-soft">
              Add member by username
            </label>
            <input
              id="username"
              name="username"
              required
              placeholder="username"
              className="w-full rounded-md border border-border-strong px-3 py-2.5 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <Button type="submit" variant="secondary">
            Add
          </Button>
        </form>
      </div>
    </section>
  );
}
