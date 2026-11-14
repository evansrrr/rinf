import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { authErrorMessage } from "../lib/auth-errors";
import { redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useT } from "@rinf/i18n";
import { Button, Field, Input } from "@rinf/ui";
import { changePassword, readCookie, SESSION_COOKIE } from "@rinf/plugin-auth";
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

  const formData = await requireCsrf(request);
  const currentPassword = String(formData.get("current_password") ?? "");
  const newPassword = String(formData.get("new_password") ?? "");

  const result = await changePassword(db, user.id, currentPassword, newPassword, {
    // Keep this device signed in; every other session is revoked so a stolen
    // cookie cannot outlive the password it was issued under.
    keepSessionToken: readCookie(request, SESSION_COOKIE),
  });
  if (!result.ok) return { error: result.error };
  return { success: true };
}

export default function SettingsPassword() {
  const { hasPassword } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const t = useT();
  const error = authErrorMessage(t, actionData && "error" in actionData ? actionData.error : null);

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">{t("auth.password.title")}</h2>
      <p className="mt-2 text-sm text-ink-soft">
        {hasPassword ? t("auth.password.change") : t("auth.password.set")}
      </p>

      <form method="post" className="mt-4 space-y-4">
        <CsrfField />
        {hasPassword && (
          <Field label={t("auth.field.currentPassword")} htmlFor="current_password">
            <Input
              id="current_password"
              name="current_password"
              type="password"
              autoComplete="current-password"
              required
            />
          </Field>
        )}

        <Field label={t("auth.field.newPassword")} htmlFor="new_password">
          <Input
            id="new_password"
            name="new_password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </Field>

        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        {actionData && "success" in actionData && (
          <p className="text-sm text-success">{t("auth.password.updated")}</p>
        )}

        <Button type="submit">
          {hasPassword ? t("auth.password.submitChange") : t("auth.password.submitSet")}
        </Button>
      </form>
    </section>
  );
}
