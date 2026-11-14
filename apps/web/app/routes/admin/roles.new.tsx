import { CsrfField } from "../../components/CsrfField";
import { requireCsrf } from "../../lib/csrf";
import { redirect, useActionData } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { Button, Field, Input } from "@rinf/ui";
import { adminCreateRole } from "../../plugins.server";
import { requireSuperAdmin } from "./guards.server";

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireSuperAdmin(db, request);

  const formData = await requireCsrf(request);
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
      <h2 className="text-lg font-semibold text-ink">Create identity group</h2>

      <form method="post" className="mt-4 max-w-md space-y-4">
        <CsrfField />
        <Field label="Role name" htmlFor="name">
          <Input id="name" name="name" required placeholder="e.g. Moderator" />
        </Field>

        {actionData?.error && <p className="text-sm text-danger" role="alert">{actionData.error}</p>}

        <Button type="submit">Create</Button>
      </form>
    </section>
  );
}
