import { redirect, useActionData } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { adminCreateRole } from "../../plugins.server";
import { requireSuperAdmin } from "./guards.server";

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireSuperAdmin(db, request);

  const formData = await request.formData();
  const name = String(formData.get("name") ?? "").trim();
  const result = await adminCreateRole(db, name);
  if (!result.ok) {
    return { error: result.error };
  }
  return redirect(`/admin/roles/${result.role.id}`);
}

export default function NewRole() {
  const actionData = useActionData<typeof action>();

  return (
    <section>
      <h2 className="text-lg font-semibold text-neutral-800">Create identity group</h2>

      <form method="post" className="mt-4 max-w-md space-y-4">
        <div>
          <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-neutral-700">
            Role name
          </label>
          <input
            id="name"
            name="name"
            required
            placeholder="e.g. Moderator"
            className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {actionData?.error && <p className="text-sm text-red-600">{actionData.error}</p>}

        <Button type="submit">Create</Button>
      </form>
    </section>
  );
}
