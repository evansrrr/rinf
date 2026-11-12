import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { createSession, registerUser, sessionCookie } from "@rinf/plugin-auth";
import { authSettings } from "../plugins.server";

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

  const formData = await request.formData();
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
      <h1 className="text-2xl font-bold text-neutral-900">Create your account</h1>
      <p className="mt-1 text-sm text-neutral-600">A username is all that is required.</p>

      <Form method="post" className="mt-6 space-y-4">
        <div>
          <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-neutral-700">
            Username
          </label>
          <input
            id="username"
            name="username"
            autoComplete="username"
            required
            placeholder="letters, numbers, _ and -"
            className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-neutral-700">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {settings.profile.nickname && (
          <div>
            <label htmlFor="display_name" className="mb-1.5 block text-sm font-medium text-neutral-700">
              Display name <span className="text-neutral-400">(optional)</span>
            </label>
            <input
              id="display_name"
              name="display_name"
              className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        )}

        {settings.profile.bio && (
          <div>
            <label htmlFor="bio" className="mb-1.5 block text-sm font-medium text-neutral-700">
              Bio <span className="text-neutral-400">(optional)</span>
            </label>
            <textarea
              id="bio"
              name="bio"
              rows={3}
              className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        )}

        {actionData?.error && <p className="text-sm text-red-600">{actionData.error}</p>}

        <Button type="submit" className="w-full">
          Create account
        </Button>
      </Form>

      <p className="mt-4 text-sm text-neutral-600">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </main>
  );
}
