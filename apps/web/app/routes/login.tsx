import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useT } from "@rinf/i18n";
import { Button, Field, Input } from "@rinf/ui";
import {
  checkLoginRateLimit,
  clientIp,
  constantTimeEqual,
  createSession,
  ensureSuperAdmin,
  loginUser,
  reconcileSuperAdmin,
  recordLoginAttempt,
  sessionCookie,
} from "@rinf/plugin-auth";
import { listProviderStatuses } from "@rinf/plugin-oauth";
import { authSettings, boot, oauthSettings } from "../plugins.server";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { authErrorMessage, type RouteAuthError } from "../lib/auth-errors";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("common.signIn");

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export type LoginActionData = { error: RouteAuthError } | null;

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

  const formData = await requireCsrf(request);
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    return { error: "missing_credentials" } satisfies LoginActionData;
  }

  const settings = await authSettings(db);
  const ip = clientIp(request);
  const secure = new URL(request.url).protocol === "https:";

  // Keep the super admin in sync with the deployer's environment before
  // authenticating: if the secrets were removed, an existing super admin is
  // demoted (and its sessions revoked) rather than staying a permanent
  // backdoor that no longer has a credential anyone can rotate.
  await reconcileSuperAdmin(db, env.RINF_ADMIN_USERNAME ?? null);

  if (settings.login.rateLimit) {
    const limit = await checkLoginRateLimit(db, username, ip, {
      maxAttempts: settings.login.maxAttempts,
      windowMinutes: settings.login.windowMinutes,
    });
    if (!limit.ok) {
      return { error: "rate_limited" } satisfies LoginActionData;
    }
  }

  // Deployer-configured super admin: recognized by environment credentials.
  // Compared in constant time — `===` would leak how much of the secret
  // matched, one byte at a time, across repeated attempts.
  if (env.RINF_ADMIN_USERNAME && env.RINF_ADMIN_PASSWORD) {
    const [usernameMatches, passwordMatches] = await Promise.all([
      constantTimeEqual(username, env.RINF_ADMIN_USERNAME),
      constantTimeEqual(password, env.RINF_ADMIN_PASSWORD),
    ]);

    if (usernameMatches && passwordMatches) {
      const admin = await ensureSuperAdmin(db, username, password);
      const token = await createSession(db, admin.id);
      return redirect("/admin", {
        headers: { "Set-Cookie": sessionCookie(token, secure, SESSION_MAX_AGE_SECONDS) },
      });
    }
  }

  const user = await loginUser(db, username, password);
  if (!user) {
    await recordLoginAttempt(db, username, ip, false);
    return { error: "invalid_credentials" } satisfies LoginActionData;
  }

  await recordLoginAttempt(db, username, ip, true);
  const token = await createSession(db, user.id);
  return redirect("/", {
    headers: { "Set-Cookie": sessionCookie(token, secure, SESSION_MAX_AGE_SECONDS) },
  });
}

export default function Login() {
  const { settings, providers, emailSent, email, error, adminConfigured } =
    useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const t = useT();

  const passwordLoginEnabled = settings.credential.password || adminConfigured;
  const anyMethodEnabled = passwordLoginEnabled || settings.credential.email || providers.length > 0;
  const actionError = authErrorMessage(t, actionData?.error);
  const queryError = authErrorMessage(t, error);

  return (
    <main id="main" className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-ink">{t("auth.login.title")}</h1>
      <p className="mt-1 text-sm text-ink-soft">{t("auth.login.subtitle")}</p>

      {providers.length > 0 && (
        <div className="mt-6 space-y-2">
          {providers.map((provider) => (
            <a
              key={provider.id}
              href={`/auth/oauth/${provider.id}`}
              className="flex w-full items-center justify-center rounded-md border border-border-strong px-4 py-2.5 text-sm font-medium text-ink-soft transition-colors hover:border-border-strong hover:text-ink"
            >
              {t("auth.login.continueWith", { provider: provider.displayName })}
            </a>
          ))}
          <div className="flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-ink-muted">{t("auth.login.or")}</span>
            <div className="h-px flex-1 bg-border" />
          </div>
        </div>
      )}

      {!anyMethodEnabled && (
        <p className="mt-6 rounded-md border border-border bg-muted px-4 py-3 text-sm text-ink-soft">
          {t("auth.login.noMethods")}
        </p>
      )}

      {passwordLoginEnabled && (
        <Form method="post" className="mt-6 space-y-4">
          <CsrfField />
          <Field label={t("auth.field.username")} htmlFor="username">
            <Input id="username" name="username" autoComplete="username" required />
          </Field>

          <Field label={t("auth.field.password")} htmlFor="password">
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </Field>

          {actionError && <p className="text-sm text-danger" role="alert">{actionError}</p>}

          <Button type="submit" className="w-full">
            {t("auth.login.submit")}
          </Button>

          <p className="text-right">
            <Link to="/auth/reset-password" className="text-sm text-primary hover:underline">
              {t("auth.login.forgot")}
            </Link>
          </p>
        </Form>
      )}

      {settings.credential.email && (
        <div className="mt-8 border-t border-border pt-6">
          <h2 className="text-sm font-semibold text-ink-soft">{t("auth.login.emailHeading")}</h2>

          {queryError && <p className="mt-3 text-sm text-danger">{queryError}</p>}

          {emailSent ? (
            <Form method="post" action="/auth/verify-code" className="mt-4 space-y-4">
              <CsrfField />
              <p className="text-sm text-ink-soft">{t("auth.code.sentTo", { email })}</p>
              <input type="hidden" name="email" value={email} />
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
              <Button type="submit" variant="secondary" className="w-full">
                {t("auth.login.verify")}
              </Button>
              <p className="text-center text-sm text-ink-muted">
                <Link to="/login" className="hover:text-primary">
                  {t("auth.code.useDifferentEmail")}
                </Link>
              </p>
            </Form>
          ) : (
            <Form method="post" action="/auth/request-code" className="mt-4 space-y-4">
              <CsrfField />
              <Field label={t("auth.field.email")} htmlFor="email">
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@school.edu"
                />
              </Field>
              <Button type="submit" variant="secondary" className="w-full">
                {t("auth.code.send")}
              </Button>
            </Form>
          )}
        </div>
      )}

      {settings.credential.password && (
        <p className="mt-6 text-sm text-ink-soft">
          {t("auth.login.noAccount")}{" "}
          <Link to="/register" className="font-medium text-primary hover:underline">
            {t("auth.login.createOne")}
          </Link>
        </p>
      )}
    </main>
  );
}
