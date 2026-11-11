import { Form, Link, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { adminDeleteRole, adminListRoles } from "../../plugins.server";
import { requireSuperAdmin } from "./guards.server";

export async function loader({ context }: LoaderFunctionArgs) {
  return { roles: await adminListRoles(context.cloudflare.env.DB) };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireSuperAdmin(db, request);

  const formData = await request.formData();
  if (String(formData.get("intent") ?? "") === "delete") {
    const roleId = String(formData.get("role_id") ?? "");
    if (roleId) await adminDeleteRole(db, roleId);
  }
  return redirect("/admin/roles");
}

export default function Roles() {
  const { roles } = useLoaderData<typeof loader>();

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-neutral-800">Identity groups</h2>
        <Link
          to="/admin/roles/new"
          className="rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
        >
          New role
        </Link>
      </div>

      {roles.length === 0 ? (
        <p className="mt-4 text-sm text-neutral-500">No roles yet. Create one to start assigning permissions.</p>
      ) : (
        <ul className="mt-4 divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
          {roles.map((role) => (
            <li key={role.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <Link
                  to={`/admin/roles/${role.id}`}
                  className="font-medium text-neutral-800 transition-colors hover:text-primary"
                >
                  {role.name}
                </Link>
                <p className="text-xs text-neutral-500">
                  {role.permission_count} permissions · {role.member_count} members
                </p>
              </div>
              <Form method="post">
                <input type="hidden" name="intent" value="delete" />
                <input type="hidden" name="role_id" value={role.id} />
                <Button type="submit" variant="ghost" size="sm">
                  Delete
                </Button>
              </Form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
