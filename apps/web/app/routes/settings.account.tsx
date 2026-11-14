import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { authErrorMessage } from "../lib/auth-errors";
import { redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useT } from "@rinf/i18n";
import { Button, Field } from "@rinf/ui";
import { deleteAccount, sessionCookie } from "@rinf/plugin-auth";
import { authSettings, currentUser } from "../plugins.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  const settings = await authSettings(db);
  return { user, purgeContent: settings.deletion.purgeContent };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const formData = await requireCsrf(request);
  const confirmation = String(formData.get("confirm") ?? "").trim();

  if (confirmation !== user.username) {
    return { error: "confirm_mismatch" };
  }

  const settings = await authSettings(db);
  await deleteAccount(db, user.id, { purgeContent: settings.deletion.purgeContent });

  const secure = new URL(request.url).protocol === "https:";
  return redirect("/", { headers: { "Set-Cookie": sessionCookie("", secure, 0) } });
}

export default function SettingsAccount() {
  const { user, purgeContent } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const t = useT();
  const error = authErrorMessage(t, actionData?.error);

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">{t("auth.account.title")}</h2>
      <p className="mt-2 text-sm text-ink-soft">
        {purgeContent ? t("auth.account.introPurge") : t("auth.account.introKeep")}
      </p>

      <form method="post" className="mt-4 space-y-4 rounded-lg border border-danger-border bg-danger-surface p-4">
        <CsrfField />
        <Field label={t("auth.account.confirm", { username: user.username })} htmlFor="confirm">
          <input
            id="confirm"
            name="confirm"
            required
            className="w-full rounded-md border border-danger-border px-3 py-2.5 focus:border-danger focus:outline-none focus:ring-1 focus:ring-danger"
          />
        </Field>

        {error && <p className="text-sm text-danger" role="alert">{error}</p>}

        <Button type="submit" className="bg-danger hover:bg-danger-strong">
          {t("auth.account.delete")}
        </Button>
      </form>
    </section>
  );
}
