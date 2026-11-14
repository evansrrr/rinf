import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useT } from "@rinf/i18n";
import { Button, Field, Input, Textarea } from "@rinf/ui";
import { createSession, registerUser, sessionCookie } from "@rinf/plugin-auth";
import { authSettings } from "../plugins.server";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { authErrorMessage } from "../lib/auth-errors";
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
    return { error: "missing_credentials" };
  }

  const result = await registerUser(db, {
    username,
    password,
    displayName: settings.profile.nickname ? displayName : undefined,
    bio: settings.profile.bio ? bio : undefined,
  });

  if ("error" in result) {
    // `result.error` is an AuthErrorCode; the copy lives in the dictionary.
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
  const t = useT();
  const error = authErrorMessage(t, actionData?.error);

  return (
    <main id="main" className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-ink">{t("auth.register.title")}</h1>
      <p className="mt-1 text-sm text-ink-soft">{t("auth.register.subtitle")}</p>

      <Form method="post" className="mt-6 space-y-4">
        <CsrfField />
        <Field label={t("auth.field.username")} htmlFor="username">
          <Input
            id="username"
            name="username"
            autoComplete="username"
            required
            placeholder={t("auth.register.usernameHint")}
          />
        </Field>

        <Field label={t("auth.field.password")} htmlFor="password">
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
                {t("auth.register.displayName")}{" "}
                <span className="text-ink-faint">{t("auth.register.optional")}</span>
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
                {t("auth.register.bio")}{" "}
                <span className="text-ink-faint">{t("auth.register.optional")}</span>
              </>
            }
            htmlFor="bio"
          >
            <Textarea id="bio" name="bio" rows={3} />
          </Field>
        )}

        {error && <p className="text-sm text-danger" role="alert">{error}</p>}

        <Button type="submit" className="w-full">
          {t("auth.register.submit")}
        </Button>
      </Form>

      <p className="mt-4 text-sm text-ink-soft">
        {t("auth.register.haveAccount")}{" "}
        <Link to="/login" className="font-medium text-primary hover:underline">
          {t("auth.login.submit")}
        </Link>
      </p>
    </main>
  );
}
