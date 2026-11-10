import { Form, Link, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { consumeVerificationCode, resetPassword } from "@rinf/plugin-auth";
import { boot } from "../plugins.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  await boot(context.cloudflare.env.DB);
  const url = new URL(request.url);
  return {
    sent: url.searchParams.get("sent") === "1",
    email: url.searchParams.get("email") ?? "",
    error: url.searchParams.get("error") ?? null,
  };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await boot(db);

  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!(await consumeVerificationCode(db, email, code, "reset_password"))) {
    return redirect(`/auth/reset-password?error=invalid_code&email=${encodeURIComponent(email)}`);
  }

  if (!password || password.length < 8) {
    return redirect(`/auth/reset-password?error=weak_password&sent=1&email=${encodeURIComponent(email)}`);
  }

  const ok = await resetPassword(db, email, password);
  if (!ok) {
    return redirect(`/auth/reset-password?error=no_account&email=${encodeURIComponent(email)}`);
  }

  return redirect("/login?reset=1");
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: "That email address is not valid.",
  email_failed: "We could not send the email. Please try again.",
  invalid_code: "That code is invalid or expired.",
  weak_password: "Password must be at least 8 characters.",
  no_account: "No account is associated with that email.",
};

export default function ResetPassword() {
  const { sent, email, error } = useLoaderData<typeof loader>();

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-neutral-900">Reset password</h1>

      {error && (
        <p className="mt-3 text-sm text-red-600">{ERROR_MESSAGES[error] ?? "Something went wrong."}</p>
      )}

      {sent ? (
        <Form method="post" className="mt-6 space-y-4">
          <p className="text-sm text-neutral-600">
            We sent a 6-digit code to <span className="font-medium text-neutral-800">{email}</span>.
          </p>
          <input type="hidden" name="email" value={email} />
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
          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-neutral-700">
              New password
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
          <Button type="submit" className="w-full">
            Reset password
          </Button>
          <p className="text-center text-sm text-neutral-500">
            <Link to="/auth/reset-password" className="hover:text-primary">
              Use a different email
            </Link>
          </p>
        </Form>
      ) : (
        <Form method="post" action="/auth/request-code" className="mt-6 space-y-4">
          <input type="hidden" name="purpose" value="reset_password" />
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-neutral-700">
              Email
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
          <Button type="submit" className="w-full">
            Send reset code
          </Button>
        </Form>
      )}

      <p className="mt-4 text-sm text-neutral-600">
        <Link to="/login" className="font-medium text-primary hover:underline">
          Back to login
        </Link>
      </p>
    </main>
  );
}
