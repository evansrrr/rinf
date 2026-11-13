import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { listUserSessions, revokeOtherSessions, revokeSession } from "@rinf/plugin-auth";
import { currentUser } from "../plugins.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const sessions = await listUserSessions(db, request, user.id);
  return { user, sessions };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const formData = await requireCsrf(request);
  const sessionId = String(formData.get("session_id") ?? "").trim();
  const revokeAll = String(formData.get("revoke_all") ?? "");

  if (revokeAll === "1") {
    await revokeOtherSessions(db, request, user.id);
  } else if (sessionId) {
    await revokeSession(db, user.id, sessionId);
  }

  return redirect("/settings/sessions");
}

export default function SettingsSessions() {
  const { sessions } = useLoaderData<typeof loader>();

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Sessions</h2>
      <p className="mt-2 text-sm text-ink-soft">
        These are the devices currently signed in to your account. Revoking a session signs that
        device out.
      </p>

      <ul className="mt-4 space-y-2">
        {sessions.map((session) => (
          <li
            key={session.id}
            className="flex items-center justify-between rounded-lg border border-border px-4 py-3"
          >
            <div>
              <p className="text-sm font-medium text-ink">
                {session.current ? "This device" : "Other device"}
              </p>
              <p className="text-xs text-ink-muted">
                Signed in {new Date(session.createdAt).toLocaleString("en-US")}
              </p>
            </div>
            {!session.current && (
              <form method="post">
                <CsrfField />
                <input type="hidden" name="session_id" value={session.id} />
                <Button type="submit" variant="ghost" size="sm">
                  Revoke
                </Button>
              </form>
            )}
          </li>
        ))}
      </ul>

      {sessions.length > 1 && (
        <form method="post" className="mt-6">
          <CsrfField />
          <input type="hidden" name="revoke_all" value="1" />
          <Button type="submit" variant="secondary">
            Log out all other devices
          </Button>
        </form>
      )}
    </section>
  );
}
