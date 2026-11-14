import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button, Field, Input, Textarea } from "@rinf/ui";
import { createSession, registerUser, sessionCookie } from "@rinf/plugin-auth";
import { authSettings } from "../plugins.server";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("common.createAccount");

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export async function loader({ context }: LoaderFunctionArgs) {
  const settings = await authSettings(context.cloudflare.env.DB);
  if (!settings.enabled) throw redirect("/");
  // Registration creates a username + password account, so it is gated on
  // password login. Email and OAuth flows create accounts on their own.
  if (!settings.credential.password) throw redirect("/");
  return { settings };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const settings = await authSettings(db);

  if (!settings.enabled || !settings.credential.password) {
    throw redirect("/");
  }

  const formData = await requireCsrf(request);
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const displayName = String(formData.get("display_name") ?? "").trim() || undefined;
  const bio = String(formData.get("bio") ?? "").trim() || undefined;

  if (!username || !password) {
    return { error: "Username and password are required." };
  }

  const result = await registerUser(db, {
    username,
    password,
    displayName: settings.profile.nickname ? displayName : undefined,
    bio: settings.profile.bio ? bio : undefined,
  });

  if ("error" in result) {
    return { error: result.error };
  }

  const token = await createSession(db, result.user.id);
  const secure = new URL(request.url).protocol === "https:";
  return redirect("/", {
    headers: { "Set-Cookie": sessionCookie(token, secure, SESSION_MAX_AGE_SECONDS) },
  });
}

export default function Register() {
  const { settings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-ink">Create your account</h1>
      <p className="mt-1 text-sm text-ink-soft">A username is all that is required.</p>

      <Form method="post" className="mt-6 space-y-4">
        <CsrfField />
        <Field label="Username" htmlFor="username">
          <Input
            id="username"
            name="username"
            autoComplete="username"
            required
            placeholder="letters, numbers, _ and -"
          />
        </Field>

        <Field label="Password" htmlFor="password">
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </Field>

        {settings.profile.nickname && (
          <Field
            label={
              <>
                Display name <span className="text-ink-faint">(optional)</span>
              </>
            }
            htmlFor="display_name"
          >
            <Input id="display_name" name="display_name" />
          </Field>
        )}

        {settings.profile.bio && (
          <Field
            label={
              <>
                Bio <span className="text-ink-faint">(optional)</span>
              </>
            }
            htmlFor="bio"
          >
            <Textarea id="bio" name="bio" rows={3} />
          </Field>
        )}

        {actionData?.error && <p className="text-sm text-danger">{actionData.error}</p>}

        <Button type="submit" className="w-full">
          Create account
        </Button>
      </Form>

      <p className="mt-4 text-sm text-ink-soft">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </main>
  );
}
