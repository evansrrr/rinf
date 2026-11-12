import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import {
  checkLoginRateLimit,
  clientIp,
  createSession,
  ensureSuperAdmin,
  loginUser,
  recordLoginAttempt,
  sessionCookie,
} from "@rinf/plugin-auth";
import { listProviderStatuses } from "@rinf/plugin-oauth";
import { authSettings, boot, oauthSettings } from "../plugins.server";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export async function loader({ request, context }: LoaderFunctionArgs) {
  const env = context.cloudflare.env;
  const db = env.DB;
  const settings = await authSettings(db);
  if (!settings.enabled) throw redirect("/");

  const oauth = await oauthSettings(db);
  const providers = listProviderStatuses(env, oauth).filter((p) => p.enabled && p.configured);

  const url = new URL(request.url);
  return {
    settings,
    providers,
    // The deployer-configured super admin signs in with the username/password
    // form, so that form stays available even when password login is disabled.
    adminConfigured: Boolean(env.RINF_ADMIN_USERNAME && env.RINF_ADMIN_PASSWORD),
    emailSent: url.searchParams.get("sent") === "1",
    email: url.searchParams.get("email") ?? "",
    error: url.searchParams.get("error") ?? null,
  };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;
  const db = env.DB;
  await boot(db);

  const formData = await request.formData();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    return { error: "Username and password are required." };
  }

  const settings = await authSettings(db);
  const ip = clientIp(request);
  const secure = new URL(request.url).protocol === "https:";

  if (settings.login.rateLimit) {
    const limit = await checkLoginRateLimit(db, username, ip, {
      maxAttempts: settings.login.maxAttempts,
      windowMinutes: settings.login.windowMinutes,
    });
    if (!limit.ok) {
      return { error: limit.reason ?? "Too many login attempts. Please try again later." };
    }
  }

  // Deployer-configured super admin: recognized by environment credentials.
  if (
    env.RINF_ADMIN_USERNAME &&
    env.RINF_ADMIN_PASSWORD &&
    username === env.RINF_ADMIN_USERNAME &&
    password === env.RINF_ADMIN_PASSWORD
  ) {
    const admin = await ensureSuperAdmin(db, username, password);
    const token = await createSession(db, admin.id);
    return redirect("/admin", {
      headers: { "Set-Cookie": sessionCookie(token, secure, SESSION_MAX_AGE_SECONDS) },
    });
  }

  const user = await loginUser(db, username, password);
  if (!user) {
    await recordLoginAttempt(db, username, ip, false);
    return { error: "Invalid username or password." };
  }

  await recordLoginAttempt(db, username, ip, true);
  const token = await createSession(db, user.id);
  return redirect("/", {
    headers: { "Set-Cookie": sessionCookie(token, secure, SESSION_MAX_AGE_SECONDS) },
  });
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: "That email address is not valid.",
  email_failed: "We could not send the email. Please try again.",
  invalid_code: "That code is invalid or expired.",
  rate_limited: "Too many requests. Please wait a moment and try again.",
};

export default function Login() {
  const { settings, providers, emailSent, email, error, adminConfigured } =
    useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  const passwordLoginEnabled = settings.credential.password || adminConfigured;
  const anyMethodEnabled = passwordLoginEnabled || settings.credential.email || providers.length > 0;

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-ink">Welcome back</h1>
      <p className="mt-1 text-sm text-ink-soft">Log in to post with your identity.</p>

      {providers.length > 0 && (
        <div className="mt-6 space-y-2">
          {providers.map((provider) => (
            <a
              key={provider.id}
              href={`/auth/oauth/${provider.id}`}
              className="flex w-full items-center justify-center rounded-md border border-border-strong px-4 py-2.5 text-sm font-medium text-ink-soft transition-colors hover:border-border-strong hover:text-ink"
            >
              Continue with {provider.displayName}
            </a>
          ))}
          <div className="flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-ink-muted">or</span>
            <div className="h-px flex-1 bg-border" />
          </div>
        </div>
      )}

      {!anyMethodEnabled && (
        <p className="mt-6 rounded-md border border-border bg-muted px-4 py-3 text-sm text-ink-soft">
          No sign-in methods are enabled right now.
        </p>
      )}

      {passwordLoginEnabled && (
        <Form method="post" className="mt-6 space-y-4">
          <div>
            <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-ink-soft">
              Username
            </label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              required
              className="w-full rounded-md border border-border-strong px-3 py-2.5 placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink-soft">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="w-full rounded-md border border-border-strong px-3 py-2.5 placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {actionData?.error && <p className="text-sm text-danger">{actionData.error}</p>}

          <Button type="submit" className="w-full">
            Log in
          </Button>

          <p className="text-right">
            <Link to="/auth/reset-password" className="text-sm text-primary hover:underline">
              Forgot password?
            </Link>
          </p>
        </Form>
      )}

      {settings.credential.email && (
        <div className="mt-8 border-t border-border pt-6">
          <h2 className="text-sm font-semibold text-ink-soft">Or continue with email</h2>

          {error && <p className="mt-3 text-sm text-danger">{ERROR_MESSAGES[error] ?? "Something went wrong."}</p>}

          {emailSent ? (
            <Form method="post" action="/auth/verify-code" className="mt-4 space-y-4">
              <p className="text-sm text-ink-soft">
                We sent a 6-digit code to <span className="font-medium text-ink">{email}</span>.
              </p>
              <input type="hidden" name="email" value={email} />
              <div>
                <label htmlFor="code" className="mb-1.5 block text-sm font-medium text-ink-soft">
                  Verification code
                </label>
                <input
                  id="code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  placeholder="123456"
                  className="w-full rounded-md border border-border-strong px-3 py-2.5 text-center text-lg tracking-widest placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <Button type="submit" variant="secondary" className="w-full">
                Verify and log in
              </Button>
              <p className="text-center text-sm text-ink-muted">
                <Link to="/login" className="hover:text-primary">
                  Use a different email
                </Link>
              </p>
            </Form>
          ) : (
            <Form method="post" action="/auth/request-code" className="mt-4 space-y-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink-soft">
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@school.edu"
                  className="w-full rounded-md border border-border-strong px-3 py-2.5 placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <Button type="submit" variant="secondary" className="w-full">
                Send code
              </Button>
            </Form>
          )}
        </div>
      )}

      {settings.credential.password && (
        <p className="mt-6 text-sm text-ink-soft">
          No account yet?{" "}
          <Link to="/register" className="font-medium text-primary hover:underline">
            Create one
          </Link>
        </p>
      )}
    </main>
  );
}
