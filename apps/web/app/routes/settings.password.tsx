import { redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { changePassword } from "@rinf/plugin-auth";
import { accountHasPassword, currentUser } from "../plugins.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  const hasPassword = await accountHasPassword(db, user.id);
  return { user, hasPassword };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const formData = await request.formData();
  const currentPassword = String(formData.get("current_password") ?? "");
  const newPassword = String(formData.get("new_password") ?? "");

  const result = await changePassword(db, user.id, currentPassword, newPassword);
  if (!result.ok) return { error: result.error };
  return { success: true };
}

export default function SettingsPassword() {
  const { hasPassword } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Password</h2>
      <p className="mt-2 text-sm text-ink-soft">
        {hasPassword ? "Change your password." : "No password set — you can add one here."}
      </p>

      <form method="post" className="mt-4 space-y-4">
        {hasPassword && (
          <div>
            <label htmlFor="current_password" className="mb-1.5 block text-sm font-medium text-ink-soft">
              Current password
            </label>
            <input
              id="current_password"
              name="current_password"
              type="password"
              autoComplete="current-password"
              required
              className="w-full rounded-md border border-border-strong px-3 py-2.5 placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        )}

        <div>
          <label htmlFor="new_password" className="mb-1.5 block text-sm font-medium text-ink-soft">
            New password
          </label>
          <input
            id="new_password"
            name="new_password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            className="w-full rounded-md border border-border-strong px-3 py-2.5 placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {actionData && "error" in actionData && (
          <p className="text-sm text-danger">{actionData.error}</p>
        )}
        {actionData && "success" in actionData && (
          <p className="text-sm text-success">Password updated.</p>
        )}

        <Button type="submit">{hasPassword ? "Change password" : "Set password"}</Button>
      </form>
    </section>
  );
}
