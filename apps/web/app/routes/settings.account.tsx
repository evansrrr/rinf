import { redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { deleteAccount, sessionCookie } from "@rinf/plugin-auth";
import { currentUser } from "../plugins.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  return { user };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const formData = await request.formData();
  const confirmation = String(formData.get("confirm") ?? "").trim();

  if (confirmation !== user.username) {
    return { error: `Type "${user.username}" to confirm.` };
  }

  await deleteAccount(db, user.id);

  const secure = new URL(request.url).protocol === "https:";
  return redirect("/", { headers: { "Set-Cookie": sessionCookie("", secure, 0) } });
}

export default function SettingsAccount() {
  const { user } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <section>
      <h2 className="text-lg font-semibold text-neutral-800">Account</h2>
      <p className="mt-2 text-sm text-neutral-600">
        Deleting your account removes your identity, sessions, and bound email. Your posts are
        kept but anonymized. This cannot be undone.
      </p>

      <form method="post" className="mt-4 space-y-4 rounded-lg border border-red-200 bg-red-50 p-4">
        <label htmlFor="confirm" className="block text-sm font-medium text-neutral-700">
          Type <span className="font-semibold">{user.username}</span> to confirm deletion
        </label>
        <input
          id="confirm"
          name="confirm"
          required
          className="w-full rounded-md border border-red-300 px-3 py-2.5 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
        />

        {actionData && "error" in actionData && (
          <p className="text-sm text-red-600">{actionData.error}</p>
        )}

        <Button type="submit" className="bg-red-600 hover:bg-red-700">
          Delete my account
        </Button>
      </form>
    </section>
  );
}
