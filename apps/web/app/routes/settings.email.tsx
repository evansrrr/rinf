import { Form, Link, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { consumeVerificationCode, setUserEmail } from "@rinf/plugin-auth";
import { accountEmail, currentUser } from "../plugins.server";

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

  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();

  if (!(await consumeVerificationCode(db, email, code, "bind_email"))) {
    return redirect(`/settings/email?error=invalid_code&email=${encodeURIComponent(email)}`);
  }

  const result = await setUserEmail(db, user.id, email);
  if (!result.ok) {
    return redirect(`/settings/email?error=email_taken&email=${encodeURIComponent(email)}`);
  }

  return redirect("/settings/email?success=1");
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: "That email address is not valid.",
  email_failed: "We could not send the email. Please try again.",
  invalid_code: "That code is invalid or expired.",
  email_taken: "That email is already in use by another account.",
  rate_limited: "Too many requests. Please wait a moment and try again.",
};

export default function SettingsEmail() {
  const { email, sent, formEmail, error, success } = useLoaderData<typeof loader>();

  return (
    <section>
      <h2 className="text-lg font-semibold text-neutral-800">Email</h2>

      {email ? (
        <p className="mt-2 text-sm text-neutral-600">
          Your email is <span className="font-medium text-neutral-800">{email}</span>. You can
          use it to log in without a password or to reset your password.
        </p>
      ) : (
        <p className="mt-2 text-sm text-neutral-600">
          No email bound yet. Bind one to enable passwordless login and password reset.
        </p>
      )}

      {success && <p className="mt-3 text-sm text-green-600">Email updated.</p>}
      {error && (
        <p className="mt-3 text-sm text-red-600">{ERROR_MESSAGES[error] ?? "Something went wrong."}</p>
      )}

      {sent ? (
        <Form method="post" className="mt-4 space-y-4">
          <p className="text-sm text-neutral-600">
            We sent a 6-digit code to{" "}
            <span className="font-medium text-neutral-800">{formEmail}</span>.
          </p>
          <input type="hidden" name="email" value={formEmail} />
          <div>
            <label htmlFor="code" className="mb-1.5 block text-sm font-medium text-neutral-700">
              Verification code
            </label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
              className="w-full rounded-md border border-neutral-300 px-3 py-2.5 text-center text-lg tracking-widest placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <Button type="submit">Verify and bind</Button>
          <p className="text-sm text-neutral-500">
            <Link to="/settings/email" className="hover:text-primary">
              Use a different email
            </Link>
          </p>
        </Form>
      ) : (
        <Form method="post" action="/auth/request-code" className="mt-4 space-y-4">
          <input type="hidden" name="purpose" value="bind_email" />
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-neutral-700">
              New email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@school.edu"
              className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <Button type="submit" variant="secondary">
            Send code
          </Button>
        </Form>
      )}
    </section>
  );
}
