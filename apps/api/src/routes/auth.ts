import { createRoute } from "@hono/zod-openapi";
import {
  apiErrorSchema,
  authSessionResponseSchema,
  csrfResponseSchema,
  emailCodeLoginRequestSchema,
  emailVerificationRequestSchema,
  loginRequestSchema,
  oauthCallbackQuerySchema,
  oauthProviderParamSchema,
  oauthStartQuerySchema,
  oauthStartResponseSchema,
  okResponseSchema,
  passwordResetRequestSchema,
  registerRequestSchema,
} from "@rinf/contracts";
import {
  checkLoginRateLimit,
  checkVerificationRateLimit,
  clientIp,
  constantTimeEqual,
  consumeVerificationCode,
  createSession,
  createVerificationCode,
  deleteSession,
  ensureSuperAdmin,
  getOrCreateUserByEmail,
  isValidEmail,
  loginUser,
  reconcileSuperAdmin,
  recordLoginAttempt,
  recordVerificationRequest,
  registerUser,
  resetPassword,
  syncSuperAdminCredential,
  type AuthErrorCode,
  type PublicUser,
} from "@rinf/plugin-auth";
import {
  completeOAuth,
  getProvider,
  getProviderConfig,
  isProviderReady,
  startOAuth,
} from "@rinf/plugin-oauth";
import { sendVerificationCode } from "../email";
import { ApiError, featureDisabled, notFound } from "../errors";
import {
  clearOauthStateCookie,
  clearSessionCookie,
  csrfCookie,
  generateCsrfToken,
  OAUTH_STATE_COOKIE,
  oauthStateCookie,
  readCookie,
  sessionCookieValue,
} from "../lib/cookies";
import { allowedOrigins, validateReturnTo } from "../lib/origins";
import type { ApiApp } from "../openapi";
import { apiPath, jsonResponse, standardErrors } from "../openapi";
import { requireAuthEnabled, requireUser } from "../guards";
import { authSettings, oauthSettings } from "../services";
import { serializeUserSummary } from "../serializers";
import { buildViewer } from "../viewer";

const AUTH_ERROR_MESSAGES: Partial<Record<AuthErrorCode, string>> = {
  username_required: "Username is required.",
  username_length: "Username must be between 2 and 32 characters.",
  username_characters: "Username may contain Unicode letters, digits, underscores, and hyphens only.",
  username_taken: "That username is already taken.",
  password_too_short: "Password must be at least 8 characters.",
  password_incorrect: "Current password is incorrect.",
  user_not_found: "No account was found for that email.",
  email_invalid: "That email address is invalid.",
  email_taken: "That email is already in use by another account.",
};

function authApiError(code: AuthErrorCode): ApiError {
  const status = code === "username_taken" || code === "email_taken" ? 409 : 400;
  return new ApiError(status, code, AUTH_ERROR_MESSAGES[code] ?? "Authentication failed.");
}

function publicUserFromRow(row: {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}): PublicUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name ?? row.username,
    avatarUrl: row.avatar_url,
  };
}

const csrfRoute = createRoute({
  method: "get",
  path: apiPath("/auth/csrf"),
  tags: ["Auth"],
  summary: "Issue a CSRF token",
  description:
    "Returns a fresh CSRF token and sets it in the HttpOnly `rinf_csrf` cookie. Send the returned token in the `X-CSRF-Token` header on every POST/PUT/PATCH/DELETE request, with credentials included so the cookie is sent too.",
  responses: {
    200: jsonResponse("The CSRF token (also set as the rinf_csrf cookie).", csrfResponseSchema),
    ...standardErrors(),
  },
});

const sessionRoute = createRoute({
  method: "get",
  path: apiPath("/auth/session"),
  tags: ["Auth"],
  summary: "Current viewer and effective permissions",
  description:
    "Returns the signed-in user (or null for anonymous callers), their effective permissions, and admin/moderator capability flags. Works without a session and for deployments with accounts disabled.",
  responses: {
    200: jsonResponse("The current viewer.", authSessionResponseSchema),
    ...standardErrors(),
  },
});

const registerRoute = createRoute({
  method: "post",
  path: apiPath("/auth/register"),
  tags: ["Auth"],
  summary: "Register a username + password account",
  description:
    "Creates an account and starts a session (`Set-Cookie: rinf_session`). Requires accounts and password login to be enabled. Display name and bio are stored only when the deployment enables those profile fields.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: registerRequestSchema } },
    },
  },
  responses: {
    201: jsonResponse("Account created and signed in.", authSessionResponseSchema),
    ...standardErrors(),
  },
});

const loginRoute = createRoute({
  method: "post",
  path: apiPath("/auth/login"),
  tags: ["Auth"],
  summary: "Sign in with username + password",
  description:
    "Authenticates with password credentials (or the deployer-configured super-admin credentials) and starts a session (`Set-Cookie: rinf_session`). Subject to login rate limiting when enabled.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: loginRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Signed in.", authSessionResponseSchema),
    ...standardErrors(),
  },
});

const logoutRoute = createRoute({
  method: "post",
  path: apiPath("/auth/logout"),
  tags: ["Auth"],
  summary: "Sign out",
  description: "Revokes the current session (if any) and clears the `rinf_session` cookie. Idempotent.",
  responses: {
    200: jsonResponse("Signed out.", okResponseSchema),
    ...standardErrors(),
  },
});

const verificationRequestRoute = createRoute({
  method: "post",
  path: apiPath("/auth/verification/request"),
  tags: ["Auth"],
  summary: "Email a verification code",
  description:
    "Sends a 6-digit code by email. `purpose=login` signs in or creates an account (requires email login enabled); `purpose=bind_email` adds an email to the signed-in account (requires a session); `purpose=reset_password` starts a password reset (requires password login enabled). Rate limited by email and IP when enabled.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: emailVerificationRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Code sent.", okResponseSchema),
    ...standardErrors(),
  },
});

const emailLoginRoute = createRoute({
  method: "post",
  path: apiPath("/auth/email/login"),
  tags: ["Auth"],
  summary: "Sign in with an email code",
  description:
    "Consumes a `purpose=login` verification code, finds or creates the account for that email, and starts a session (`Set-Cookie: rinf_session`).",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: emailCodeLoginRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Signed in.", authSessionResponseSchema),
    ...standardErrors(),
  },
});

const passwordResetRoute = createRoute({
  method: "post",
  path: apiPath("/auth/password/reset"),
  tags: ["Auth"],
  summary: "Reset a forgotten password with an email code",
  description:
    "Consumes a `purpose=reset_password` code, sets the new password (at least 8 characters), and revokes every session for the account.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: passwordResetRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Password reset.", okResponseSchema),
    ...standardErrors(),
  },
});

const oauthStartRoute = createRoute({
  method: "get",
  path: apiPath("/auth/oauth/{provider}/start"),
  tags: ["Auth"],
  summary: "Start an OAuth / SSO sign-in",
  description:
    "Returns the provider's authorization URL. Navigate the browser to it. `returnTo` may be a same-origin path starting with `/` or an absolute URL on an origin listed in `RINF_ALLOWED_ORIGINS`; invalid values fall back to `/` so the flow can never become an open redirect.",
  request: {
    params: oauthProviderParamSchema,
    query: oauthStartQuerySchema,
  },
  responses: {
    200: jsonResponse("Authorization URL.", oauthStartResponseSchema),
    ...standardErrors(),
  },
});

const oauthCallbackRoute = createRoute({
  method: "get",
  path: apiPath("/auth/oauth/{provider}/callback"),
  tags: ["Auth"],
  summary: "OAuth / SSO callback",
  description:
    "Browser redirect endpoint called by the provider. On success it sets the `rinf_session` cookie and responds with `302` to the `returnTo` supplied at start. On failure it redirects (`302`) to `<frontend>/login?error=<reason>` where `<frontend>` is the first allowed origin (or the API origin if none is configured) and `<reason>` is `missing_code`, `invalid_state`, or `exchange_failed`.",
  request: {
    params: oauthProviderParamSchema,
    query: oauthCallbackQuerySchema,
  },
  responses: {
    302: { description: "Redirect to the frontend (sets rinf_session on success)." },
    ...standardErrors(),
    400: jsonResponse("OAuth callback failed.", apiErrorSchema),
  },
});

export function registerAuthRoutes(api: ApiApp): void {
  api.openapi(csrfRoute, async (c) => {
    const token = generateCsrfToken();
    c.header("Set-Cookie", csrfCookie(token, c.req.raw, c.env));
    c.header("Cache-Control", "no-store");
    return c.json({ csrfToken: token }, 200);
  });

  api.openapi(sessionRoute, async (c) => {
    const user = c.get("user");
    return c.json(
      {
        viewer: {
          user: serializeUserSummary(user, c.get("publicOrigin")),
          permissions: c.get("permissions"),
          isSuperAdmin: c.get("isSuperAdmin"),
          canModerate: c.get("canModerate"),
        },
      },
      200
    );
  });

  api.openapi(registerRoute, async (c) => {
    requireAuthEnabled(c);
    const db = c.get("db");
    const env = c.env;
    const settings = await authSettings(db);
    if (!settings.credential.password) throw featureDisabled("Password registration is disabled.");

    const body = c.req.valid("json");
    const username = body.username.trim();
    const password = body.password;
    if (!username || !password) {
      throw new ApiError(400, "missing_credentials", "Username and password are required.");
    }
    const displayName = settings.profile.nickname ? body.displayName?.trim() || undefined : undefined;
    const bio = settings.profile.bio ? body.bio?.trim() || undefined : undefined;

    const result = await registerUser(db, { username, password, displayName, bio });
    if ("error" in result) throw authApiError(result.error);

    const token = await createSession(db, result.user.id);
    c.header("Set-Cookie", sessionCookieValue(token, c.req.raw, env));
    const viewer = await buildViewer(db, result.user, c.get("publicOrigin"));
    return c.json({ viewer }, 201);
  });

  api.openapi(loginRoute, async (c) => {
    requireAuthEnabled(c);
    const db = c.get("db");
    const env = c.env;
    const raw = c.req.raw;
    const body = c.req.valid("json");
    const username = body.username.trim();
    const password = body.password;
    if (!username || !password) {
      throw new ApiError(400, "missing_credentials", "Username and password are required.");
    }

    const settings = await authSettings(db);
    if (!settings.credential.password) throw featureDisabled("Password login is disabled.");
    const ip = clientIp(raw);

    if (settings.login.rateLimit) {
      const limit = await checkLoginRateLimit(db, username, ip, {
        maxAttempts: settings.login.maxAttempts,
        windowMinutes: settings.login.windowMinutes,
      });
      if (!limit.ok) {
        const retryAfter = limit.retryAfterSeconds ?? settings.login.windowMinutes * 60;
        throw new ApiError(
          429,
          "rate_limited",
          limit.reason ?? "Too many login attempts. Please try again later.",
          { retryAfterSeconds: retryAfter },
          { "Retry-After": String(retryAfter) }
        );
      }
    }

    const adminUsername = env.RINF_ADMIN_USERNAME?.trim() || null;
    const adminPassword = env.RINF_ADMIN_PASSWORD || null;
    const hasAdminCredentials = Boolean(adminUsername && adminPassword);
    // Keep the deployer-managed super admin in sync before authenticating. Only
    // treat the admin as configured when both halves of the credential exist.
    await reconcileSuperAdmin(db, hasAdminCredentials ? adminUsername : null);

    if (adminUsername && adminPassword) {
      const submittedAdmin =
        username.toLowerCase() === adminUsername.toLowerCase();
      if (submittedAdmin) {
        // Reserve the configured username from normal password login. A failed
        // comparison never falls through to the stored database hash, and
        // rotating the env secret only takes effect on a successful sign-in.
        if (!(await constantTimeEqual(password, adminPassword))) {
          await recordLoginAttempt(db, username, ip, false);
          throw new ApiError(401, "invalid_credentials", "Incorrect username or password.");
        }
        // Synchronize the stored hash and revoke old sessions when the
        // deployer rotated the password secret.
        await syncSuperAdminCredential(db, adminUsername, adminPassword);
        const admin = await ensureSuperAdmin(db, adminUsername, adminPassword);
        const token = await createSession(db, admin.id);
        c.header("Set-Cookie", sessionCookieValue(token, raw, env));
        const viewer = await buildViewer(db, publicUserFromRow(admin), c.get("publicOrigin"));
        return c.json({ viewer }, 200);
      }
    }

    const user = await loginUser(db, username, password);
    if (!user) {
      await recordLoginAttempt(db, username, ip, false);
      throw new ApiError(401, "invalid_credentials", "Incorrect username or password.");
    }

    await recordLoginAttempt(db, username, ip, true);
    const token = await createSession(db, user.id);
    c.header("Set-Cookie", sessionCookieValue(token, raw, env));
    const viewer = await buildViewer(db, user, c.get("publicOrigin"));
    return c.json({ viewer }, 200);
  });

  api.openapi(logoutRoute, async (c) => {
    const db = c.get("db");
    if (c.get("authEnabled")) {
      await deleteSession(db, c.req.raw);
    }
    c.header("Set-Cookie", clearSessionCookie(c.req.raw, c.env));
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(verificationRequestRoute, async (c) => {
    requireAuthEnabled(c);
    const db = c.get("db");
    const env = c.env;
    const body = c.req.valid("json");
    const email = body.email.trim().toLowerCase();
    const purpose = body.purpose;

    if (!isValidEmail(email)) {
      throw new ApiError(400, "email_invalid", "That email address is invalid.");
    }

    const settings = await authSettings(db);
    if (purpose === "login" && !settings.credential.email) {
      throw featureDisabled("Email login is disabled.");
    }
    if (purpose === "reset_password" && !settings.credential.password) {
      throw featureDisabled("Password login is disabled.");
    }
    if (purpose === "bind_email") requireUser(c);

    if (settings.verification.rateLimit) {
      const ip = clientIp(c.req.raw);
      const limit = await checkVerificationRateLimit(db, email, ip, {
        emailMinuteMax: settings.verification.emailMinuteMax,
        emailDayMax: settings.verification.emailDayMax,
        ipMinuteMax: settings.verification.ipMinuteMax,
        ipHourMax: settings.verification.ipHourMax,
      });
      if (!limit.ok) {
        const retryAfter = limit.retryAfterSeconds ?? 60;
        throw new ApiError(
          429,
          "rate_limited",
          limit.reason ?? "Too many verification requests. Please try again later.",
          { retryAfterSeconds: retryAfter },
          { "Retry-After": String(retryAfter) }
        );
      }
      await recordVerificationRequest(db, email, ip, purpose);
    }

    const { code } = await createVerificationCode(db, email, purpose);
    try {
      await sendVerificationCode(email, code, env, purpose);
    } catch {
      throw new ApiError(502, "email_failed", "Could not send the verification email.");
    }
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(emailLoginRoute, async (c) => {
    requireAuthEnabled(c);
    const db = c.get("db");
    const settings = await authSettings(db);
    if (!settings.credential.email) throw featureDisabled("Email login is disabled.");

    const body = c.req.valid("json");
    const email = body.email.trim().toLowerCase();
    const code = body.code.trim();
    const valid = await consumeVerificationCode(db, email, code, "login");
    if (!valid) throw new ApiError(400, "invalid_code", "That code is invalid or has expired.");

    const row = await getOrCreateUserByEmail(db, email);
    const user = publicUserFromRow(row);
    const token = await createSession(db, user.id);
    c.header("Set-Cookie", sessionCookieValue(token, c.req.raw, c.env));
    const viewer = await buildViewer(db, user, c.get("publicOrigin"));
    return c.json({ viewer }, 200);
  });

  api.openapi(passwordResetRoute, async (c) => {
    requireAuthEnabled(c);
    const db = c.get("db");
    const settings = await authSettings(db);
    if (!settings.credential.password) throw featureDisabled("Password login is disabled.");

    const body = c.req.valid("json");
    const email = body.email.trim().toLowerCase();
    const code = body.code.trim();
    if (!(await consumeVerificationCode(db, email, code, "reset_password"))) {
      throw new ApiError(400, "invalid_code", "That code is invalid or has expired.");
    }
    if (!body.newPassword || body.newPassword.length < 8) {
      throw new ApiError(400, "password_too_short", "Password must be at least 8 characters.");
    }
    const ok = await resetPassword(db, email, body.newPassword);
    if (!ok) throw new ApiError(404, "user_not_found", "No account was found for that email.");
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(oauthStartRoute, async (c) => {
    requireAuthEnabled(c);
    const db = c.get("db");
    const env = c.env;
    const settings = await oauthSettings(db);
    const provider = getProvider(c.req.valid("param").provider);
    if (!provider || !isProviderReady(env, settings, provider.id)) {
      throw notFound("OAuth provider is not available.");
    }
    const config = getProviderConfig(env, provider.id);
    if (!config) throw notFound("OAuth provider is not configured.");

    const redirectUri = `${c.get("publicOrigin")}/api/v1/auth/oauth/${provider.id}/callback`;
    const returnTo = validateReturnTo(c.req.valid("query").returnTo, env);
    const browserBinding = generateCsrfToken();
    const authorizeUrl = await startOAuth(
      db,
      provider,
      config,
      redirectUri,
      returnTo,
      browserBinding
    );
    c.header("Set-Cookie", oauthStateCookie(browserBinding, c.req.raw, env));
    return c.json({ authorizeUrl }, 200);
  });

  api.openapi(oauthCallbackRoute, async (c) => {
    requireAuthEnabled(c);
    const db = c.get("db");
    const env = c.env;
    const settings = await oauthSettings(db);
    const provider = getProvider(c.req.valid("param").provider);
    if (!provider || !isProviderReady(env, settings, provider.id)) {
      throw notFound("OAuth provider is not available.");
    }
    const config = getProviderConfig(env, provider.id);
    if (!config) throw notFound("OAuth provider is not configured.");

    const redirectUri = `${c.get("publicOrigin")}/api/v1/auth/oauth/${provider.id}/callback`;
    const browserBinding = readCookie(c.req.raw, OAUTH_STATE_COOKIE) ?? "";
    const result = await completeOAuth(
      db,
      provider,
      config,
      new URL(c.req.url),
      redirectUri,
      browserBinding
    );
    if (!result.ok) {
      const frontendOrigin = allowedOrigins(env)[0] ?? c.get("publicOrigin");
      const location = `${frontendOrigin}/login?error=${encodeURIComponent(result.error)}`;
      const headers = new Headers({ Location: location });
      headers.append("Set-Cookie", clearOauthStateCookie(c.req.raw, env));
      return new Response(null, { status: 302, headers });
    }

    const headers = new Headers({ Location: result.redirectTo });
    headers.append("Set-Cookie", sessionCookieValue(result.token, c.req.raw, env));
    headers.append("Set-Cookie", clearOauthStateCookie(c.req.raw, env));
    return new Response(null, { status: 302, headers });
  });
}
