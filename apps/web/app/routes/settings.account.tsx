import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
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
    return { error: `Type "${user.username}" to confirm.` };
  }

  const settings = await authSettings(db);
  await deleteAccount(db, user.id, { purgeContent: settings.deletion.purgeContent });

  const secure = new URL(request.url).protocol === "https:";
  return redirect("/", { headers: { "Set-Cookie": sessionCookie("", secure, 0) } });
}

export default function SettingsAccount() {
  const { user, purgeContent } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Account</h2>
      <p className="mt-2 text-sm text-ink-soft">
        Deleting your account removes your identity, sessions, and bound email.
        {purgeContent
          ? " Your posts and comments will also be deleted."
          : " Your posts and comments are kept but anonymized."}{" "}
        This cannot be undone.
      </p>

      <form method="post" className="mt-4 space-y-4 rounded-lg border border-danger-border bg-danger-surface p-4">
        <CsrfField />
        <Field
          label={
            <>
              Type <span className="font-semibold">{user.username}</span> to confirm deletion
            </>
          }
          htmlFor="confirm"
        >
          <input
            id="confirm"
            name="confirm"
            required
            className="w-full rounded-md border border-danger-border px-3 py-2.5 focus:border-danger focus:outline-none focus:ring-1 focus:ring-danger"
          />
        </Field>

        {actionData && "error" in actionData && (
          <p className="text-sm text-danger">{actionData.error}</p>
        )}

        <Button type="submit" className="bg-danger hover:bg-danger-strong">
          Delete my account
        </Button>
      </form>
    </section>
  );
}
