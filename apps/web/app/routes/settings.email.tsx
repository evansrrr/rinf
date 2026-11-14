import { Form, Link, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useT } from "@rinf/i18n";
import { Button, Field, Input } from "@rinf/ui";
import { consumeVerificationCode, setUserEmail } from "@rinf/plugin-auth";
import { accountEmail, currentUser } from "../plugins.server";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { authErrorMessage } from "../lib/auth-errors";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const email = await accountEmail(db, user.id);
  const url = new URL(request.url);
  return {
    user,
    email,
    sent: url.searchParams.get("sent") === "1",
    formEmail: url.searchParams.get("email") ?? "",
    error: url.searchParams.get("error") ?? null,
    success: url.searchParams.get("success") === "1",
  };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const formData = await requireCsrf(request);
  const email = String(formData.get("email") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();

  if (!(await consumeVerificationCode(db, email, code, "bind_email"))) {
    return redirect(`/settings/email?error=invalid_code&email=${encodeURIComponent(email)}`);
  }

  const result = await setUserEmail(db, user.id, email);
  if (!result.ok) {
    // result.error is an AuthErrorCode (email_invalid / email_taken).
    return redirect(`/settings/email?error=${result.error}&email=${encodeURIComponent(email)}`);
  }

  return redirect("/settings/email?success=1");
}

export default function SettingsEmail() {
  const { email, sent, formEmail, error, success } = useLoaderData<typeof loader>();
  const t = useT();
  const errorMessage = authErrorMessage(t, error);

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">{t("auth.email.title")}</h2>

      {email ? (
        <p className="mt-2 text-sm text-ink-soft">{t("auth.email.bound", { email })}</p>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">{t("auth.email.unbound")}</p>
      )}

      {success && <p className="mt-3 text-sm text-success">{t("auth.email.updated")}</p>}
      {errorMessage && <p className="mt-3 text-sm text-danger">{errorMessage}</p>}

      {sent ? (
        <Form method="post" className="mt-4 space-y-4">
          <CsrfField />
          <p className="text-sm text-ink-soft">{t("auth.code.sentTo", { email: formEmail })}</p>
          <input type="hidden" name="email" value={formEmail} />
          <Field label={t("auth.field.code")} htmlFor="code">
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
              className="text-center text-lg tracking-widest"
            />
          </Field>
          <Button type="submit">{t("auth.email.verifyBind")}</Button>
          <p className="text-sm text-ink-muted">
            <Link to="/settings/email" className="hover:text-primary">
              {t("auth.code.useDifferentEmail")}
            </Link>
          </p>
        </Form>
      ) : (
        <Form method="post" action="/auth/request-code" className="mt-4 space-y-4">
          <CsrfField />
          <input type="hidden" name="purpose" value="bind_email" />
          <Field label={t("auth.field.newEmail")} htmlFor="email">
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@school.edu"
            />
          </Field>
          <Button type="submit" variant="secondary">
            {t("auth.code.send")}
          </Button>
        </Form>
      )}
    </section>
  );
}
