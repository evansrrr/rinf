# rinf Frontend Integration Guide (for AI Coding Assistants)

This document is the contract between the rinf backend and any frontend you
build for it. rinf ships **only the backend API**; you own the UI, routing,
design system, and client-side state. Use this guide together with the OpenAPI
document to build a frontend that matches the deployed server.

## How to use this guide

1. Read this file end to end before scaffolding a frontend.
2. Treat `docs/api/openapi.json` (also served live at
   `GET /api/v1/openapi.json`) as the authoritative schema reference. Every
   path, query parameter, request body, response shape, and enum in this guide
   is described there.
3. Ask the deployer for the **API origin** (e.g. `https://api.example.com` or
   the same origin as the frontend) and whether the frontend is served from the
   same site or a different origin. This determines the CORS and cookie setup
   (see [Deployment and origins](#2-deployment-and-origins)).
4. Build against the live API using the concrete rules below. Do not modify the
   backend, invent endpoints, or assume fields that are not in the OpenAPI
   document.
5. Generated TypeScript types can be produced from `docs/api/openapi.json`
   (for example with `openapi-typescript`), or copy from
   `packages/contracts/src` if the frontend lives in this repository.

---

## 1. What the backend gives you

The backend is a Cloudflare Worker (`apps/api`) backed by D1 (SQLite) and an
optional R2 bucket for avatars. It exposes a versioned JSON API under
`/api/v1`, plus:

- **Site capabilities** — `GET /api/v1/site` tells the frontend which features
  are enabled in this deployment. Never hard-code admin settings.
- **Accounts and sessions** — username/password registration and login,
  optional passwordless email-code login, optional OAuth/SSO (GitHub, Google,
  generic OpenID Connect), account settings, sessions, and deletion.
- **Posts and comments** — public feed, search, post lifecycle with
  pre-publication review, one-level reply comments, and Markdown rendering
  when enabled.
- **Engagement** — idempotent likes, bookmarks, and comment subscriptions.
- **Notifications** — in-app notification feed with unread count.
- **Moderation** — report submission, moderator queues for pending posts,
  reports, and author appeals.
- **Administration** — roles, a fixed permission catalog, role membership,
  user listing, site settings, and a dashboard summary for the super admin.
- **Analytics** — optional server-side daily rollups of page and post views,
  recorded by the frontend and summarized for the super admin.

Feature modules (`auth`, `comments`, `admin`, `markdown`, `oauth`,
`engagement`, `notifications`, `analytics`) are compiled into the backend;
there is no runtime plugin discovery and no frontend code is served by the API.

---

## 2. Deployment and origins

### Base URLs

- API root: `${API_ORIGIN}/api/v1`
- OpenAPI document: `${API_ORIGIN}/api/v1/openapi.json`
- Avatars: `${API_ORIGIN}/avatars/<key>` (absolute `avatarUrl` values are
  returned by the API, so usually you just render them as-is)

The API returns absolute avatar URLs built from `RINF_PUBLIC_ORIGIN` when set,
otherwise from the incoming request origin. Configure `RINF_PUBLIC_ORIGIN` to
your canonical API origin in production.

### Recommended deployment: same-site

Serve the frontend on the same origin as the API, or put the frontend on a
subdomain behind Cloudflare and proxy `/api/*` and `/avatars/*` to the Worker.
Cookies stay first-party and `SameSite=Lax` works without special browser
settings.

- Frontend calls `/api/v1/...` on its own origin.
- Set `RINF_ALLOWED_ORIGINS` to the exact frontend origin (e.g.
  `https://forum.example.com`). If the browser and API share an origin, the
  API origin is also accepted for same-origin requests; listing the public
  frontend origin is still recommended for OAuth redirects and local proxies.

### Optional deployment: separate frontend origin (cross-site)

For example, frontend on `https://forum.pages.dev` and API on
`https://rinf-api.example.workers.dev`.

- Set `RINF_ALLOWED_ORIGINS` to the exact frontend origin(s), comma- or
  space-separated. No wildcards are supported.
- Set `RINF_COOKIE_SAMESITE=none` so the `rinf_session` and `rinf_csrf`
  cookies are sent cross-site. The API always adds `Secure` in this mode, so
  both origins must use HTTPS in production.
- The browser can block third-party cookies in some privacy modes. Prefer
  same-site deployments for production; test cross-site mode in the target
  browsers.
- OAuth callbacks redirect to the first origin listed in
  `RINF_ALLOWED_ORIGINS` on failure, and `returnTo` may be a full URL on an
  allowed origin.

### Worker environment variables (deployer-owned)

The frontend never receives these values directly; it discovers effective
feature flags from `GET /api/v1/site`.

| Variable | Purpose |
| --- | --- |
| `RINF_SITE_NAME` | Site name shown in `GET /api/v1/site`. Defaults to `rinf`. |
| `RINF_PUBLIC_ORIGIN` | Canonical public API origin for absolute avatar URLs. |
| `RINF_ALLOWED_ORIGINS` | Exact frontend origins allowed by CORS, mutations, and OAuth `returnTo`. |
| `RINF_COOKIE_SAMESITE` | `lax` (default) or `none` (cross-site; forces `Secure`). |
| `RINF_ADMIN_USERNAME`, `RINF_ADMIN_PASSWORD` | Super-admin credentials (sign in through `POST /api/v1/auth/login`). |
| `RESEND_API_KEY`, `RESEND_FROM` | Send verification codes by email. Without a key, codes are logged server-side for local development. |
| `OAUTH_GITHUB_CLIENT_ID/SECRET` | GitHub OAuth credentials. Redirect URI: `${API_ORIGIN}/api/v1/auth/oauth/github/callback`. |
| `OAUTH_GOOGLE_CLIENT_ID/SECRET` | Google OAuth credentials. Redirect URI: `${API_ORIGIN}/api/v1/auth/oauth/google/callback`. |
| `OAUTH_OIDC_ISSUER/CLIENT_ID/SECRET` | Generic OpenID Connect SSO. Redirect URI: `${API_ORIGIN}/api/v1/auth/oauth/oidc/callback`. |

The R2 binding `AVATARS` is optional. Without it, avatar uploads are disabled
(`capabilities.auth.profile.avatarUpload` is `false`) but existing avatar URLs
still render.

---

## 3. API conventions

- **Format**: JSON over HTTPS. Request bodies are JSON except avatar uploads
  (`multipart/form-data` with a `file` field).
- **Naming**: camelCase fields. IDs are opaque strings; never parse them.
- **Timestamps**: ISO 8601 UTC strings, e.g. `2026-01-01T00:00:00.000Z`. Use
  `new Date(value)` in the frontend.
- **Pagination**: list endpoints accept `page` (1-based, default 1, max 2000)
  and `pageSize` (1–100, default 20) and return:

  ```json
  {
    "items": [],
    "pagination": { "page": 1, "pageSize": 20, "hasMore": false }
  }
  ```

  `hasMore` is true when at least one more page exists. Some privileged or
  auxiliary lists (`moderation/*`, `admin/*` roles/permissions) are unpaginated
  arrays wrapped in `{ "items": [...] }`; check OpenAPI.

- **Error envelope**: every non-2xx JSON response has:

  ```json
  {
    "error": {
      "code": "validation_failed",
      "message": "Request validation failed.",
      "details": [{ "path": "title", "message": "Title is required.", "code": "..." }]
    }
  }
  ```

  Branch UI logic on `error.code`, and use `error.message` only as a fallback.
  Validation errors use `code: "validation_failed"` with field issues in
  `error.details` (`path` uses dot notation for nested fields). Field-level
  `invalidField` errors have the same `details` shape.

- **Rate limits**: `429` responses set `Retry-After` (seconds) and include
  `details.retryAfterSeconds`. Show a countdown or disable the action.

- **HTTP status usage**:
  - `200`/`201` success, `204` CORS preflight only.
  - `400` validation or business-rule failure (`bad_request`,
    `validation_failed`, `invalid_code`, `password_too_short`,
    `password_incorrect`, `confirm_mismatch`, `invalid_parent`,
    `cannot_subscribe_own_post`, `role_name_invalid`, ...).
  - `401 unauthorized` — protected endpoint without a valid session.
  - `403` — `forbidden`, `origin_not_allowed`, `csrf_failed`,
    `feature_disabled`, or `avatar_disabled`.
  - `404 not_found` — missing or non-public resource (also used for
    disabled public user pages).
  - `409` — unique conflicts (`username_taken`, `email_taken`,
    `role_name_taken`).
  - `413`/`415` — avatar too large / unsupported image type.
  - `429 rate_limited` — login, verification, or content write budget.
  - `500 internal_error` — unexpected server error; show a generic message.

- **Stable error codes** (from `@rinf/contracts`):

  `bad_request`, `validation_failed`, `unauthorized`, `forbidden`,
  `not_found`, `method_not_allowed`, `rate_limited`, `csrf_failed`,
  `origin_not_allowed`, `feature_disabled`, `conflict`, `internal_error`,
  `missing_credentials`, `invalid_credentials`, `username_required`,
  `username_length`, `username_characters`, `username_taken`,
  `password_too_short`, `password_incorrect`, `user_not_found`,
  `email_invalid`, `email_taken`, `invalid_code`,
  `verification_rate_limited`, `email_failed`, `confirm_mismatch`,
  `avatar_disabled`, `avatar_too_large`, `avatar_unsupported`, `oauth_failed`,
  `invalid_parent`, `cannot_subscribe_own_post`, `role_name_invalid`,
  `role_name_taken`, `role_not_found`.

- **Raw vs rendered content**: posts and comments return both `content` (raw
  Markdown/plain text authored by the user) and `contentHtml` (server-rendered,
  sanitized HTML). Render `contentHtml` for display; use `content` only for
  edit forms and previews you sanitize yourself. Card `excerpt` is plain text.

- **Absolute avatar URLs**: `avatarUrl` is either `null` or an absolute URL.
  Use it directly in `<img src>`.

### Capability discovery

Call `GET /api/v1/site` once on boot and drive UI from
`capabilities`:

```json
{
  "site": { "name": "rinf", "apiVersion": "v1" },
  "capabilities": {
    "auth": {
      "enabled": true,
      "anonymousPosting": true,
      "passwordLogin": true,
      "emailLogin": false,
      "oauthProviders": [
        { "id": "github", "displayName": "GitHub", "enabled": false, "configured": false, "ready": false }
      ],
      "profile": { "nickname": true, "bio": true, "avatar": true, "avatarUpload": false, "userPage": true },
      "deletion": { "purgeContent": false }
    },
    "comments": { "allowAnonymous": false },
    "markdown": { "enabled": false },
    "moderation": { "prePublishReview": false },
    "analytics": { "enabled": false },
    "uploads": { "avatarMaxBytes": 2097152 }
  }
}
```

Rules:

- If `capabilities.auth.enabled` is `false`, all account endpoints return
  `403 feature_disabled`; hide login/registration/profile UI and run in
  anonymous mode. Anonymous posting/commenting flags still apply.
- Show OAuth buttons only for providers with `ready: true` (`enabled` and
  `configured`). If `enabled` is true but `configured` is false, the deployer
  still has to set credentials.
- Show "Sign in to post" only if `anonymousPosting` is false; hide the composer
  entirely if it is false and the viewer is anonymous.
- Show Markdown hints/editor only when `capabilities.markdown.enabled` is true;
  otherwise treat content as plain text.
- Show avatar upload controls only when `profile.avatarUpload` is true, and
  validate size against `uploads.avatarMaxBytes` (2 MB) before uploading.
- If `prePublishReview` is true, explain to authors that new/edited posts wait
  for approval and show `status: "pending"` in their own post views.
- If `analytics.enabled` is true, you may record views with
  `POST /api/v1/analytics/views`; when false, skip recording entirely (the
  endpoint returns `403 feature_disabled`).
- Admin settings can change at runtime. Re-fetch `/site` on navigation/login
  and after an admin saves settings.

---

## 4. Browser client requirements

### Cookies and CSRF (mandatory)

Authentication uses two HttpOnly cookies managed by the browser:

- `rinf_session` — session cookie (30 days, `Path=/`, `HttpOnly`,
  `SameSite=Lax` by default; `SameSite=None; Secure` in cross-site mode).
- `rinf_csrf` — CSRF double-submit cookie (long-lived, `HttpOnly`).

Every request must include credentials (`credentials: "include"`) so cookies
are sent and stored. Never store session tokens or CSRF tokens in
`localStorage`.

For any mutating request (`POST`, `PUT`, `PATCH`, `DELETE`):

1. Call `GET /api/v1/auth/csrf` to obtain `{ csrfToken }`. The server also sets
   the matching `rinf_csrf` cookie.
2. Send `X-CSRF-Token: <csrfToken>` with `credentials: "include"`.
3. The browser must send an allowed `Origin` (or `Referer`). Do not strip these
   headers. An unlisted origin on any request returns
   `403 origin_not_allowed`; a missing/mismatched token returns
   `403 csrf_failed`.

The CSRF token is not tied to the session, so fetch it once per page load and
refresh it after a `csrf_failed` response (retry the request once).

CORS is enabled only for exact origins in `RINF_ALLOWED_ORIGINS` plus the
request's own origin, always with `Access-Control-Allow-Credentials: true` and
`Vary: Origin`. Wildcards are never used. Allowed request headers are
`Content-Type`, `X-CSRF-Token`, and `Accept`; `Retry-After` is exposed to
browser JS.

### Origin configuration troubleshooting

- `403 origin_not_allowed` on a mutation despite a valid token: add the exact
  frontend origin (scheme + host + port, no trailing slash/path) to
  `RINF_ALLOWED_ORIGINS` and reload.
- Cookies not persisting in cross-site mode: ensure `RINF_COOKIE_SAMESITE=none`
  and that both sites are HTTPS. Test without third-party-cookie blocking.
- CORS preflight failures: the API allows `Content-Type`, `X-CSRF-Token`, and
  `Accept`; do not add custom request headers without checking the backend.

### Rendering user content safely

- `contentHtml` is sanitized on the server (raw HTML is escaped, dangerous link
  protocols blocked). It is safe to inject into an element with
  `innerHTML`/`dangerouslySetInnerHTML`. Do not build HTML from `content`
  yourself unless you use a vetted renderer.
- Titles, excerpts, display names, bios, and notification text are plain text;
  render them as text nodes.
- `avatarUrl` comes from the API. Do not construct avatar URLs manually.
- Never put untrusted content in `href`, `src`, or inline event handlers.

### Reference API client (TypeScript)

This client handles JSON, credentials, CSRF bootstrap/retry, and the error
envelope. Adapt the storage/UI layer to your framework.

```ts
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type RequestOptions = Pick<RequestInit, "headers" | "signal" | "cache"> & {
  body?: unknown;
};

export class ApiClient {
  private readonly baseUrl: string;
  private csrfToken: string | null = null;
  private csrfPromise: Promise<string> | null = null;

  constructor(baseUrl = "/api/v1") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  private csrf(force = false): Promise<string> {
    if (!force && this.csrfToken) return Promise.resolve(this.csrfToken);
    if (!this.csrfPromise) {
      this.csrfPromise = (async () => {
        const response = await fetch(`${this.baseUrl}/auth/csrf`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new ApiError(
            response.status,
            data?.error?.code ?? "internal_error",
            data?.error?.message ?? "Could not fetch a CSRF token."
          );
        }
        this.csrfToken = data.csrfToken as string;
        return this.csrfToken;
      })().finally(() => {
        this.csrfPromise = null;
      });
    }
    return this.csrfPromise;
  }

  async request<T>(method: HttpMethod, path: string, options: RequestOptions = {}): Promise<T> {
    const mutating = method !== "GET";
    for (let attempt = 0; ; attempt += 1) {
      const headers = new Headers(options.headers);
      headers.set("Accept", "application/json");
      let body: BodyInit | undefined;
      if (options.body instanceof FormData) {
        body = options.body; // Let the browser set the multipart boundary.
      } else if (options.body !== undefined) {
        headers.set("Content-Type", "application/json");
        body = JSON.stringify(options.body);
      }
      if (mutating) headers.set("X-CSRF-Token", await this.csrf(attempt > 0));

      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body,
        credentials: "include",
        signal: options.signal,
        cache: options.cache,
      });
      const data = await response.json().catch(() => null);

      if (response.ok) return data as T;

      const error = data?.error ?? {};
      const retryAfter = Number(response.headers.get("Retry-After") ?? undefined);
      if (mutating && response.status === 403 && error.code === "csrf_failed" && attempt === 0) {
        continue; // Refresh the token and retry once.
      }
      throw new ApiError(
        response.status,
        error.code ?? "internal_error",
        error.message ?? `Request failed with HTTP ${response.status}.`,
        error.details,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined
      );
    }
  }

  get<T>(path: string, options: Pick<RequestOptions, "headers" | "signal"> = {}) {
    return this.request<T>("GET", path, options);
  }
  post<T>(path: string, body?: unknown) {
    return this.request<T>("POST", path, { body });
  }
  put<T>(path: string, body?: unknown) {
    return this.request<T>("PUT", path, { body });
  }
  patch<T>(path: string, body?: unknown) {
    return this.request<T>("PATCH", path, { body });
  }
  delete<T>(path: string, body?: unknown) {
    return this.request<T>("DELETE", path, { body });
  }
}
```

Usage notes:

- Build query strings with `URLSearchParams` and omit `undefined` values.
- For cross-origin deployments, instantiate with the full API root:
  `new ApiClient("https://api.example.com/api/v1")`.
- A custom `Content-Type` is only needed for JSON; leave `FormData` uploads to
  the browser. `Accept` is allowed by CORS.

---

## 5. Authentication and account flows

### Boot sequence

On app start:

1. `GET /api/v1/site` → capabilities.
2. `GET /api/v1/auth/session` → `{ viewer: { user, permissions, isSuperAdmin, canModerate } }`.
3. `GET /api/v1/auth/csrf` → prime the CSRF token before the first mutation.

`viewer.user` is `null` for anonymous visitors. Check
`viewer.isSuperAdmin` and `viewer.canModerate` for privileged navigation.
`viewer.permissions` is the effective permission list (defaults + roles; all
permissions for the super admin).

### Registration and password login

- `POST /api/v1/auth/register`
  Body: `{ username, password, displayName?, bio? }`
  Response `201`: `{ viewer }` and `Set-Cookie: rinf_session`.
  Username: 2–32 Unicode letters/digits/`_`/`-`. Password: 8–200 chars.
  Display name and bio are stored only when the deployment enables those
  profile fields. Errors: `400 username_*` / `password_too_short`;
  `409 username_taken`; `403 feature_disabled`.
- `POST /api/v1/auth/login`
  Body: `{ username, password }`
  Response `200`: `{ viewer }` and session cookie. The deployer-configured
  super-admin account signs in through this same endpoint. Errors:
  `400 missing_credentials`, `401 invalid_credentials`, `429 rate_limited`.
- `POST /api/v1/auth/logout`
  Response `200`: `{ ok: true }`, revokes the session and clears the cookie.
  Idempotent.

Sessions last 30 days. There is no refresh endpoint; when the API returns
`401 unauthorized`, clear local viewer state and route to login. Do not show
password values anywhere; registration/login forms should use
`autocomplete="username"` / `"current-password"` / `"new-password"`.

### Email verification codes (when `capabilities.auth.emailLogin` is true)

1. `POST /api/v1/auth/verification/request`
   Body: `{ email, purpose }` where `purpose` is `"login"` (default),
   `"bind_email"`, or `"reset_password"`.
   Response `200`: `{ ok: true }`. A 6-digit code is emailed (in local
   deployments without `RESEND_API_KEY`, it is logged server-side). Requests
   are rate limited per email/IP (`429 rate_limited`).
2. Passwordless login: `POST /api/v1/auth/email/login`
   Body: `{ email, code }` → `200 { viewer }` and session cookie.
3. Password reset: `POST /api/v1/auth/password/reset`
   Body: `{ email, code, newPassword }` (min 8 chars) → `200 { ok: true }`.
   All existing sessions for the account are revoked; the frontend should
   treat the user as signed out and send them to login.
4. Bind email (signed in): `POST /api/v1/me/email`
   Body: `{ email, code }` → `200 Account`.

Codes are single-use and expire after 10 minutes. Errors: `400 invalid_code`,
`400 email_invalid`, `409 email_taken`, `400 password_too_short`.

### OAuth / SSO

Only offer providers with `ready: true` from `/site`.

1. Fetch the start endpoint and navigate the browser to the returned
   `authorizeUrl`:
   - `GET /api/v1/auth/oauth/{provider}/start?returnTo=<encoded>`
   - `{provider}` is `github`, `google`, or `oidc`.
   - Response `200`: `{ authorizeUrl }`.
   - `returnTo` should be a same-origin path (e.g. `/posts/123`) or an
     absolute URL on an allowed origin. The backend validates it and falls
     back to `/` if invalid (open-redirect protection).
2. The provider redirects back to the API callback
   (`${API_ORIGIN}/api/v1/auth/oauth/{provider}/callback`), which sets
   `rinf_session` and `302` redirects to the validated `returnTo`.
3. On failure the API redirects to
   `<first allowed origin or API origin>/login?error=<reason>` with `reason`
   in `missing_code`, `invalid_state`, `exchange_failed`. The login page
   should read `?error` from the URL and show a friendly message, then remove
   the query parameter.

Register the exact callback URL with each OAuth provider:
`${API_ORIGIN}/api/v1/auth/oauth/{provider}/callback`.

### Account settings (requires session)

- `GET /api/v1/me` → `Account`:
  `{ user, bio, email, hasPassword }`.
- `PATCH /api/v1/me/profile`
  Body: `{ displayName?, bio? }` (omit to keep; send `null` or `""` to clear;
  fields disabled by deployment settings are ignored) → `200 Account`.
- `POST /api/v1/me/avatar`
  `multipart/form-data` with field `file` (JPEG, PNG, or WebP; max 2 MB;
  detected by file signature, not the declared MIME type).
  → `200 Account` with updated absolute `avatarUrl`.
  Errors: `403 avatar_disabled` (setting off or no R2 binding),
  `413 avatar_too_large`, `415 avatar_unsupported`.
  Optional client-side compression is a frontend concern; the backend enforces
  the real limits. Old R2 files are deleted after a successful replacement.
- `POST /api/v1/me/password`
  Body: `{ currentPassword, newPassword }`. `currentPassword` is required when
  the account has a password; pass `""` for email/OAuth-only accounts. Min 8
  characters. Keeps the current session and revokes all others. → `{ ok: true }`.
- Sessions:
  - `GET /api/v1/me/sessions` → `{ items: [{ id, current, createdAt, expiresAt }] }`
  - `DELETE /api/v1/me/sessions/{id}` → `{ ok: true }` (idempotent)
  - `DELETE /api/v1/me/sessions` → `{ ok: true }` revokes all other sessions
- `DELETE /api/v1/me`
  Body: `{ confirm }` where `confirm` must equal the username exactly.
  → `{ ok: true }`; clears the session cookie. Depending on
  `capabilities.auth.deletion.purgeContent`, content is anonymized or deleted.
  Errors: `400 confirm_mismatch`.

### Public profiles

Available when `capabilities.auth.profile.userPage` is true (otherwise 404):

- `GET /api/v1/users/{username}` → `{ user: UserProfile, isOwnProfile }`.
  `bio` is `null` when profile bios are disabled.
- `GET /api/v1/users/{username}/posts?page=&pageSize=` → paginated
  `PostSummary`.

Use `/users/{username}` links from post/comment authors. If the endpoint
returns 404, show a "profile unavailable" state rather than a broken page.

---

## 6. Posts, comments, engagement, notifications, analytics, search

### Posts

Statuses: `published` (public), `pending` (awaiting pre-publication review),
`hidden` (removed; still visible to its author and moderators via detail
endpoint).

- `GET /api/v1/posts?page=&pageSize=` → paginated `PostSummary`. Public,
  newest first, published only.
- `POST /api/v1/posts`
  Body: `{ title, content }` (trimmed, non-empty; title ≤ 200 chars, content
  ≤ 50,000 chars). Signed-in callers need `post:create`; signed-out callers
  need `capabilities.auth.anonymousPosting`. Response `201` is a full
  `PostDetail` (note: `engagement` is nested here and `capabilities` is
  included). Subject to a write budget of 5 posts per 10 minutes per
  account/IP (`429 rate_limited` with `Retry-After`). When pre-publication
  review is enabled, the created post has `status: "pending"` and is not
  listed publicly until approved. Anonymous posts have `author: null`.
- `GET /api/v1/posts/{id}` → `PostDetail`:
  `{ id, title, content, contentHtml, excerpt, status, author, createdAt,
  updatedAt, commentCount, engagement: { likeCount, liked, bookmarked,
  subscribed }, capabilities: { canEdit, canDelete, canComment, canReport,
  canAppeal } }`.
  Non-published posts return 404 unless the caller is the author or holds
  `post:moderate`. Author and moderator views should still render the post.
- `PATCH /api/v1/posts/{id}`
  Body: `{ title?, content? }` (partial). Author or `post:edit:any`.
  When pre-publication review is enabled, an author edit returns the post to
  `pending`; a moderator (`post:edit:any`) editing keeps the current status.
- `DELETE /api/v1/posts/{id}` → `{ ok: true }`. Soft-deletes to `hidden`.
  Author or `post:delete:any`. Idempotent.
- `GET /api/v1/search?q=&all=&page=&pageSize=` → paginated `PostSummary`.
  Case-insensitive substring search on title/body, title matches ranked first
  then newest. By default searches only the last 365 days; pass `all=true` to
  search all history (the query parameter is the literal string `true`).
  Empty/whitespace `q` returns an empty page.

Use `capabilities` from `PostDetail` rather than recomputing permissions for
buttons. `PostSummary` (used in lists) contains `likeCount`, `commentCount`,
`liked`, `bookmarked`, `subscribed` at the top level and `excerpt`; it does not
include the body or capabilities. Fetch detail when opening a post.

### Comments

Comments are returned as a **flat array** in `GET
/api/v1/posts/{id}/comments` (published post only; 404 otherwise):

```json
{
  "items": [
    {
      "id": "c1",
      "postId": "p1",
      "parentId": null,
      "content": "Top-level",
      "contentHtml": "Top-level",
      "author": { "id": "u1", "username": "alice", "displayName": "Alice", "avatarUrl": null },
      "status": "published",
      "createdAt": "2026-01-01T00:00:00.000Z",
      "updatedAt": "2026-01-01T00:00:00.000Z",
      "capabilities": { "canEdit": true, "canDelete": true }
    }
  ]
}
```

- Nest replies in the UI by grouping items on `parentId`. Replies are limited
  to **one level**: a reply's `parentId` must point to a top-level comment on
  the same post; otherwise `400 invalid_parent`. Missing parents return `404`.
- `parentId` of `null` (or omitted) creates a top-level comment. Anonymous
  comments have `author: null`. Signed-out commenting requires
  `capabilities.comments.allowAnonymous`; it is forced true when accounts are
  disabled. Signed-in callers need `comment:create`.
- `POST /api/v1/posts/{id}/comments`
  Body: `{ content, parentId? }` → `201 Comment`. Subject to the comment write
  budget (20 comments per 10 minutes per account/IP). Content is trimmed and
  must be non-empty (≤ 10,000 chars).
- `PATCH /api/v1/comments/{id}` Body `{ content }` → `200 Comment`. Author or
  `comment:edit:any`.
- `DELETE /api/v1/comments/{id}` → `{ ok: true }` (hard delete). Author, post
  author, or `comment:delete:any`. Comments are deleted without cascading
  replies, so an orphaned reply can appear with a missing `parentId` target;
  render missing-parent replies at top level.
- Comment `capabilities.canEdit`/`canDelete` come from the server and should
  control the visible actions.

### Engagement (idempotent)

All six endpoints require a session and return the resulting post engagement
state `{ likeCount, liked, bookmarked, subscribed }`:

- `PUT /api/v1/posts/{id}/like` / `DELETE /api/v1/posts/{id}/like`
- `PUT /api/v1/posts/{id}/bookmark` / `DELETE /api/v1/posts/{id}/bookmark`
- `PUT /api/v1/posts/{id}/subscription` / `DELETE /api/v1/posts/{id}/subscription`

Use PUT to enable and DELETE to disable; repeating either is safe. A like only
notifies the post author on the absent-to-present transition. Subscribing to
your own post returns `400 cannot_subscribe_own_post` (hide the subscribe
control when the viewer is the post author). Lists:

- `GET /api/v1/me/bookmarks?page=&pageSize=` → paginated `PostSummary`
  (published posts only, newest bookmark first).
- `GET /api/v1/me/subscriptions?page=&pageSize=` → paginated `PostSummary`
  (published posts only, newest subscription first).

Optimistic updates are fine if you reconcile with the returned state object.

### Notifications

- `GET /api/v1/notifications?page=&pageSize=` →
  `{ items: Notification[], pagination, unreadCount }`, newest first.
  `Notification` fields: `id`, `type`, `read`, `createdAt`, `actor` (nullable;
  null for system moderation notices), `postId`, `post` (`{ id, title }` or
  null when deleted/non-public), `commentId`.
  Types: `comment`, `reply`, `like`, `subscription`, `post_approved`,
  `post_rejected`, `post_removed`, `appeal_approved`, `appeal_rejected`.
- `PUT /api/v1/notifications/read` → `{ ok: true }`, marks all read
  idempotently. Use `unreadCount` for the badge; refresh after marking read.

### Analytics (optional)

Call `POST /api/v1/analytics/views` only when `capabilities.analytics.enabled`
is true (from `/site`); otherwise it returns `403 feature_disabled`.

- Body: `{ metric: "page_view" | "post_view", postId? }` → `200 { ok: true }`.
  - `page_view` records a site-wide view; omit `postId` (`400` if present).
  - `post_view` records a view of one published post; `postId` is required
    (`400` without it, `404` if the post does not exist or is not published).
- Recording is rate limited to 60 events per 10 minutes per signed-in user or
  client IP (`429 rate_limited` with `Retry-After`). Send events best-effort
  after navigation or post render and ignore failures so analytics never blocks
  the UI.
- It is a normal mutation: send the CSRF header through your `ApiClient` (a
  bare `navigator.sendBeacon` call cannot attach the required header).

### Reporting and appeals

- `POST /api/v1/reports`
  Body: `{ targetType: "post" | "comment", targetId, reason }` → `201 Report`.
  Requires a session; reason trimmed non-empty (≤ 1000 chars); target must
  exist (404 otherwise). Content stays visible until a moderator resolves or
  dismisses the report.
- `POST /api/v1/appeals`
  Body: `{ targetType: "post", targetId, reason }` → `201 Appeal`.
  Only the author of a `hidden` post may appeal (403 otherwise). Show the
  appeal form when `PostDetail.capabilities.canAppeal` is true. Pending or
  published posts cannot be appealed.

---

## 7. Moderation and administration

Privileged endpoints return `403 forbidden` without the required permission;
`401 unauthorized` when not signed in; `403 feature_disabled` when accounts
are disabled.

### Moderator endpoints (`viewer.canModerate` / permission `post:moderate`)

- `GET /api/v1/moderation/posts` → `{ items: ModerationPost[] }`, oldest
  pending first. `ModerationPost` includes raw `content`, `contentHtml`,
  `status`, `author`, `createdAt`, `updatedAt`.
- `POST /api/v1/moderation/posts/{id}/approve` → `200 ModerationPost`
  (publishes, notifies author `post_approved`).
- `POST /api/v1/moderation/posts/{id}/reject` → `200 ModerationPost`
  (hides, notifies author `post_rejected`; author may appeal).
- `GET /api/v1/moderation/reports` → `{ items: ModerationReport[] }` with
  reporter summary and target preview
  `{ type, id, title, postId }` (comment snippet truncated to 140 chars).
- `POST /api/v1/moderation/reports/{id}/resolve` → `{ ok: true }`. Removes the
  reported content: posts become `hidden` (author notified `post_removed`),
  comments are hard-deleted.
- `POST /api/v1/moderation/reports/{id}/dismiss` → `{ ok: true }`, leaves
  content untouched.
- `GET /api/v1/moderation/appeals` → `{ items: ModerationAppeal[] }` with
  `user` and `post` previews (oldest first).
- `POST /api/v1/moderation/appeals/{id}/approve` → `{ ok: true }` (post
  restored to `published`, author notified `appeal_approved`).
- `POST /api/v1/moderation/appeals/{id}/reject` → `{ ok: true }` (post stays
  hidden, author notified `appeal_rejected`).

These queue endpoints are not paginated in `v1`. Show them in full and refresh
after each action. Moderators can also see hidden/pending posts by direct
`GET /api/v1/posts/{id}` when they hold `post:moderate`.

### Super-admin endpoints (`viewer.isSuperAdmin`)

- `GET /api/v1/admin` → `{ roleCount, pendingPostCount, moderation: { prePublishReview } }`.
- `GET /api/v1/admin/settings` → `Settings`:
  `auth` (`anonymousPosting`, `profile.{nickname,bio,avatar,userPage}`,
  `credential.{password,email}`, `verification.{rateLimit,emailMinuteMax,
  emailDayMax,ipMinuteMax,ipHourMax}`, `login.{rateLimit,maxAttempts,
  windowMinutes}`, `deletion.{purgeContent}`),
  `comments.{allowAnonymous}`, `moderation.{prePublishReview}`,
  `markdown.{enabled}`, `oauth.{github,google,oidc}`, `analytics.{enabled}`.
  `auth.enabled` is deployment-level and is intentionally not exposed; UI-only
  settings (theme, avatar compression) are also not part of the API.
- `PATCH /api/v1/admin/settings` → `200 Settings`. Partial update; send only
  changed fields nested to the same shape. Boolean flags and non-negative
  integers only. `auth.enabled` and unknown fields are ignored. After saving,
  re-fetch `/api/v1/site` (your client cache too) because effective
  capabilities may have changed.
- `GET /api/v1/admin/analytics?days=30` →
  `{ range: { from, to, days }, totals: { pageViews, postViews }, daily: [{ day, pageViews, postViews }], topPosts: [{ postId, title, views }] }`.
  `days` is 1–365 (default 30) of UTC days ending today. `daily` has one
  zero-filled entry per day, oldest first; `topPosts` lists up to ten posts by
  views, with `title: null` when the post is no longer published.
- `GET /api/v1/admin/permissions` → `{ items: [{ id, description, category }] }`
  with categories `posts`, `comments`, `moderation`. This catalog is fixed.
- Roles:
  - `GET /api/v1/admin/roles` → `{ items: RoleSummary[] }`
  - `POST /api/v1/admin/roles` Body `{ name }` → `201 RoleSummary`
  - `GET /api/v1/admin/roles/{id}` → `RoleDetail` (summary plus `permissions`
    and `members`)
  - `PATCH /api/v1/admin/roles/{id}` Body `{ name }` → `200 RoleDetail`
  - `DELETE /api/v1/admin/roles/{id}` → `{ ok: true }` (members keep their
    accounts; grants/memberships removed)
  - `PUT /api/v1/admin/roles/{id}/permissions` Body `{ permissions: string[] }`
    → `200 RoleDetail` (complete replacement; unknown permission IDs ignored;
    default permissions are always held by signed-in users and cannot be
    revoked by role assignment)
  - `POST /api/v1/admin/roles/{id}/members` Body `{ username }` →
    `200 RoleDetail` (idempotent; 404 if user does not exist)
  - `DELETE /api/v1/admin/roles/{id}/members/{userId}` → `200 RoleDetail`
    (idempotent)
  Role name rules: trimmed, 2–40 chars, unique case-insensitively. Errors:
  `400 role_name_invalid`, `409 role_name_taken`, `404 role_not_found`.
- `GET /api/v1/admin/users?q=&page=&pageSize=` → paginated
  `AdminUser` (`id`, `username`, `displayName`, `avatarUrl`, `email`,
  `roleIds`, `createdAt`). `q` filters by username prefix. Link users to roles
  using `roleIds`.

Default signed-in permissions are `post:create`, `post:edit:own`,
`post:delete:own`, `comment:create`, `comment:edit:own`,
`comment:delete:own`, `comment:delete:own_post`. Roles can grant
`post:edit:any`, `post:delete:any`, `comment:edit:any`, `comment:delete:any`,
`post:moderate`, and other catalog entries. Only `post:moderate` (or super
admin) unlocks moderator routes; `viewer.canModerate` reflects this.

---

## 8. Suggested frontend architecture

You can use any framework (React, Vue, Svelte, Solid, plain HTML/JS, a
meta-framework, etc.). The following structure maps cleanly onto the API:

### Screens

- **Home / feed** (`/`) — `/site`, `/auth/session`, paginated `/posts`;
  search box using `/search`.
- **Post detail** (`/posts/:id`) — `GET /posts/:id` + `GET /posts/:id/comments`;
  render `contentHtml`, engagement buttons from `engagement`/`capabilities`,
  comment composer, report action, appeal action for hidden own posts.
- **Post editor** (`/posts/new`, `/posts/:id/edit`) — reads
  `capabilities.markdown.enabled`; respects pending/review status after submit;
  shows validation errors by field path.
- **Auth pages** — login (password, optional email-code, ready OAuth buttons),
  register (respect `passwordLogin`), forgot/reset password, OAuth error banner
  from `?error`.
- **Account settings** — profile (displayName/bio conditional on capability
  flags), avatar upload (<= `uploads.avatarMaxBytes`, show resulting
  `avatarUrl`), email bind if email login enabled, password change
  (`hasPassword` decides whether current password is required), sessions list
  and revoke, account deletion with username confirmation.
- **User profile** (`/users/:username`) — `/users/:username` +
  `/users/:username/posts`.
- **Personal** — `/me/bookmarks`, `/me/subscriptions`, `/notifications`
  (unread badge + mark all read).
- **Moderation** (`/moderation`, only if `viewer.canModerate`) — tabs for
  pending posts, reports, appeals; approve/reject/resolve/dismiss actions with
  confirmation for destructive ones.
- **Admin** (`/admin`, only if `viewer.isSuperAdmin`) — summary, roles
  (create/rename/delete, permission checkboxes, member add/remove), users
  (search/paginate, show roles), settings form (load from `/admin/settings`,
  PATCH only changed fields, then refresh `/site`), analytics dashboard from
  `/admin/analytics` with a day-range selector.

### State and data fetching

- Keep three top-level stores/contexts: `site` (capabilities), `viewer`
  (session + permissions), and `csrf` (inside the API client).
- Derive UI permission checks from `viewer.permissions`,
  `viewer.isSuperAdmin`, `viewer.canModerate`, and per-entity `capabilities`.
  Never infer permissions from username or client-side role names.
- Design list pages around `{ items, pagination: { page, pageSize, hasMore } }`.
  Prefer "load more" or page buttons based on `hasMore`; always send the
  `page`/`pageSize` you render.
- Treat `excerpt` as plain text and `contentHtml` as trusted only because it
  comes from the API; still keep CSP/hardening in mind for your own app.
- Dates are ISO UTC strings; format relative times client-side (e.g.
  "3 hours ago") and use the user's locale/timezone.
- For forms, map `error.details` (when array with `path`) back to fields.
  Otherwise show a form-level alert with `error.message`.

### Minimum error-handling matrix

| Status / code | Recommended UX |
| --- | --- |
| `401 unauthorized` | Clear viewer state; open login with return path. |
| `403 csrf_failed` | Refresh CSRF token and retry once, then show a session/security error. |
| `403 origin_not_allowed` | Configuration error: show a clear message for the deployer/maintainer; do not loop-retry. |
| `403 feature_disabled` | Hide/disable the feature and refresh `/site`. |
| `403 forbidden` | Show "You do not have permission" and hide the action if `capabilities` say so. |
| `400 validation_failed` | Inline field errors from `details` where paths match, else a toast. |
| `404 not_found` | Not-found/private-content view; refresh lists. |
| `409` (`*_taken`) | Inline duplicate-name/email message. |
| `413` / `415` on upload | Show size/type limit from `uploads.avatarMaxBytes` and accepted types. |
| `429 rate_limited` | Disable action and show countdown from `Retry-After`/`details.retryAfterSeconds`. |
| `5xx` | Generic retryable error state. |

### Empty and edge states to handle

- Anonymous deployment (`auth.enabled=false`): no login UI, posting/comments
  controlled by capability flags, authors null.
- Pre-publication review on: author sees `pending`/`hidden` own posts via
  detail; others get 404; notification types `post_approved`/`post_rejected`.
- No posts / no comments / no notifications / empty search / empty queue.
- Deleted post referenced from notification: `notification.post === null`;
  render a neutral fallback and no link.
- Deleted comment parent: display reply at top level or with an orphan marker.
- Avatar `null`: render initials/placeholder; `avatarUpload` false when R2 is
  unbound.
- Mobile and keyboard accessibility: semantic forms, labels, focus styles,
  `aria-live` for async errors, proper button disabled states.

---

## 9. Backend behavior notes and limits

- **Write budgets**: 5 post creates per 10 minutes per account/IP; 20 comment
  creates per 10 minutes per account/IP. `429` includes `Retry-After`.
- **Login/verification limits**: configurable by the deployer (default login:
  5 attempts per 15 minutes; verification: 1 code/minute, 5/day per email,
  5/minute and 20/hour per IP). Both return `429 rate_limited`.
- **Post deletion is soft**: status becomes `hidden`; the author can still
  open it and appeal. Comment deletion is hard.
- **Pre-publication review** applies to new posts (status `pending`) and author
  edits (re-enter `pending`). Moderator edits do not change status.
- **Search window**: last 365 days unless `all=true`; literal `%`/`_` are
  escaped in the query.
- **Notification fan-out**: likes notify only on transition; comments notify
  post author, parent comment author on replies, and subscribers (excluding
  the actor; some combinations can produce multiple notifications, e.g. a
  subscriber replying to a comment).
- **Avatar serving**: `GET/HEAD /avatars/<key>` with long immutable cache and
  `X-Content-Type-Options: nosniff`; the API returns absolute URLs.
- **Publishing settings changes** take effect immediately; a frontend that
  caches `/site` should refetch after admin mutations and on auth changes.

---

## 10. Build-and-test checklist for generated frontends

Before declaring a frontend done, verify against a local or staging API:

1. Boot sequence: `/site`, `/auth/session`, `/auth/csrf` all succeed; anonymous
   state renders without errors.
2. Register, login, logout, and session refresh after page reload (cookie-based
   session persists; no token in web storage).
3. Every mutation sends credentials and `X-CSRF-Token`; deleting the token from
   the client and retrying recovers via `/auth/csrf`; requests from an
   unlisted origin are not attempted in production.
4. Create/edit/delete a post; verify `contentHtml` rendering, Markdown vs
   plain-text behavior, validation errors, and optional anonymous posting.
5. With pre-publication review enabled: author sees pending status; moderator
   approves/rejects; author receives notifications and can appeal a hidden
   post; moderator sees the appeal queue.
6. Comment on a post, reply to a comment, attempt a reply-to-reply (UI should
   prevent or show `invalid_parent`), edit/delete own comment, verify post
   author can delete comments on their post, and test anonymous comments when
   enabled.
7. Like/bookmark/subscribe and un-like/un-bookmark/unsubscribe twice (PUT and
   DELETE idempotency); verify bookmark/subscription pages and notification
   read state. Subscribing to own post should be hidden or show the error.
8. Search: results, `all=true` toggle if you expose it, empty query state.
9. Report a post and comment; resolve and dismiss as moderator; verify the
   content list refreshes and removed content disappears for non-moderators.
10. Account settings: update profile, upload a valid image and an invalid/too
    large file (verify 415/413 messaging), list/revoke sessions, change
    password, delete a throwaway account with exact username confirmation.
11. Admin: create/rename/delete role, set permissions, add/remove member by
    username, verify the member gains/loses moderator capability after
    refreshing `/auth/session`, update settings and check `/site` reflects
    them.
12. Responsive layout, keyboard-only navigation, focus management on dialogs,
    and accessible form errors.

---

## 11. Guardrails for AI coding assistants

**Do**

- Use `docs/api/openapi.json` (or the runtime endpoint) for every request and
  response shape.
- Send `credentials: "include"` on every request and `X-CSRF-Token` on every
  mutation.
- Gate features on `/api/v1/site` capabilities and per-entity server
  `capabilities`.
- Render server-provided `contentHtml` for post/comment bodies and treat all
  other user strings as plain text.
- Handle the stable error envelope, including `validation_failed` details and
  `429` retry hints.
- Keep the session cookie HttpOnly; never read/write it from JavaScript and
  never store tokens in web storage.
- Respect deployment-configured limits and update choices after settings
  changes by refetching `/site`.

**Don't**

- Don't add endpoints, fields, query params, or auth schemes that are not in
  this guide / OpenAPI document.
- Don't assume `author` is non-null (anonymous posts/comments and deleted
  accounts yield `null` authors).
- Don't assume post list items contain the full body or capabilities — fetch
  detail.
- Don't flatten moderation endpoints as paginated responses; they return plain
  `{ items }` lists.
- Don't build a client-side "toggle" endpoint for likes/bookmarks/subscriptions
  — use the idempotent PUT/DELETE routes.
- Don't try to enable/disable `auth.enabled` from the admin settings screen;
  it is backend/deployment owned.
- Don't use wildcard CORS or proxy around CSRF/Origin checks.
- Don't commit real secrets or admin credentials into frontend code or env
  files.

---

## 12. Further references

- `docs/api/openapi.json` — full OpenAPI 3.1 document (generated by
  `pnpm openapi` from the backend routes; served live at
  `GET /api/v1/openapi.json`).
- `packages/contracts/src` — Zod schemas and TypeScript types for every DTO.
- `README.md` — backend setup, deployment, environment variables, and
  super-admin configuration.
- `docs/PLAN.md` — architecture, module layout, and roadmap.
