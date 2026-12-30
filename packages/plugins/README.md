# Feature modules

One directory per feature module. Modules are workspace packages compiled into
the API Worker at build time. There is no runtime discovery, hot-loading, or
third-party extension contract; rinf is a modular monolith.

A module depends on `@rinf/core` in one direction and owns its tables, data
layer, and tests. The HTTP/OpenAPI routes that compose modules live in
`apps/api/src/routes`, and shared DTOs live in `packages/contracts`.

Modules (workspace packages under `packages/plugins/`):

| Module | Purpose | Depends on | Status |
| --- | --- | --- | --- |
| `auth` | users, sessions, password + email-code login, tunable rate limiting, avatar upload, profile, sessions, account deletion, super admin, anonymous-posting toggle | — | done |
| `comments` | one-level reply comments on posts | `auth` | done |
| `admin` | RBAC roles, fixed permission catalog, user assignment, pre-publication review, reports and appeals | `auth` | done |
| `markdown` | safe server-side Markdown rendering and plain-text excerpts | — | done |
| `oauth` | OAuth / SSO login (GitHub, Google, OpenID Connect), deployer-configured | `auth` | done |
| `engagement` | likes, bookmarks, subscriptions | `auth` | done |
| `notifications` | in-app notifications | `auth` | done |
| `qq` | official QQ open-platform bot | — | planned |
| `analytics` | optional daily page/post view rollups | — | done |
| `levels` | gamification / levels | `auth` | planned |

## auth

The account system is a feature-flag-driven module: `username` is the only
mandatory field, and every other capability (nickname, bio, avatar, user page,
credential method, OAuth connector, anonymous posting) is toggled by a
`SettingsStore` key under the `auth.*` namespace. Credentials are modelled as a
strategy/connector abstraction, so GitHub/Google OAuth drop in without touching
the login flow. Sessions are opaque tokens stored in D1; passwords are hashed
with WebCrypto PBKDF2-SHA256.

Implemented capabilities:

- **Password login** (`auth.credential.password`) — username + password.
- **Email verification codes** (`auth.credential.email`) — passwordless login via
  a one-time code sent through Resend (`RESEND_API_KEY`). Requests are rate
  limited per email and per IP (`auth.verification.rate_limit`).
- **Profile fields** (`auth.profile.nickname` / `.bio` / `.avatar`) — updated
  through the account API.
- **Avatar upload** — stored in R2 (`AVATARS` binding); validated server-side
  by size and file signature (JPEG, PNG, WebP, max 2 MB). Client-side
  compression is a frontend concern.
- **User page** (`auth.profile.user_page`) — public profile and user-posts API.
- **Anonymous posting** (`auth.anonymous_posting`) — allow or require sign-in to
  post.
- **Master switch** (`auth.enabled`) — when disabled the account system is not
  registered and the site degrades to a pure-anonymous community.
- **Session management** — list active sessions and revoke individual sessions
  or all other devices through the account API.
- **Account deletion** (`auth.deletion.purge_content`) — delete an account while
  either anonymizing (default) or purging its posts and comments.
- **Super admin** — a deployer-configured account (`RINF_ADMIN_USERNAME` /
  `RINF_ADMIN_PASSWORD`) that bypasses RBAC.
- **Tunable rate limiting** — password-login and email-code thresholds are
  adjustable via `SettingsStore` (see `auth.login.*` and `auth.verification.*`).

## admin

Role-based access control and site governance, layered on top of `auth`. The
super admin (deployer-configured) is the only built-in privileged identity;
ordinary privileges are granted by assigning users to **identity groups**
(roles), each holding a subset of a **fixed permission catalog**.

- **Fixed permission catalog** — posts (`post:create`, `post:edit:own`,
  `post:delete:own`, `post:edit:any`, `post:delete:any`), comments
  (`comment:create`, `comment:edit:own`, `comment:delete:own`,
  `comment:delete:own_post`, `comment:edit:any`, `comment:delete:any`), and
  moderation (`post:moderate`).
- **Default permissions** — every signed-in user holds the `:own` permissions
  (create/edit/delete their own posts and comments) without any role.
- **Identity groups** — create, rename, delete roles; assign permissions and
  members; manage users via `/api/v1/admin/*`.
- **Pre-publication review** (`moderation.pre_publish_review`, default off) —
  when enabled, new posts are held as `pending` until a `post:moderate` holder
  approves them in the moderation queue.
- **Reports** — users report posts/comments; moderators resolve (remove the
  content) or dismiss reports via `/api/v1/moderation/reports/*`.
- **Post/comment deletion** — soft-delete posts (`post:delete:own` / `:any`) and
  hard-delete comments (`comment:delete:own` / `:own_post` / `:any`), enforced
  through the RBAC permission check.

## comments

Comments on posts, modelled as top-level comments plus one level of replies.
Authorship is resolved through the `auth` module's user resolver. Comments
require sign-in by default, toggleable via `comments.allow_anonymous`. Comments
can be deleted by their author, the post author (own post), or a
`comment:delete:any` holder.

## markdown

A capability module: it registers no schema, permissions, or routes. It
provides a server-side Markdown renderer (`renderMarkdown` /
`markdownToPlainText`) used by the API to produce `contentHtml` and excerpts,
and the `markdown.enabled` setting (default off). When disabled, the API
escapes plain text instead of rendering Markdown.

- **Safe by default** — the renderer uses `html: false` (raw HTML is escaped)
  and a link-protocol allowlist that blocks `javascript:`, `data:`, and other
  dangerous schemes, so rendered output is safe to insert as HTML.
- **Server-side rendering** — post bodies and comment text are rendered on the
  server; card excerpts are reduced to plain text via `markdownToPlainText`.
- **Decoupled from comments** — rendering is applied by the API route layer, so
  the `comments` module never depends on `markdown`.

## oauth

OAuth / SSO login as an optional module. It implements the authorization-code
flow for three providers — GitHub, Google, and a generic OpenID Connect SSO —
all sharing one code path. Every provider is **disabled by default** and must be
turned on in two steps:

1. **Configure client credentials** via Worker environment variables:
   - GitHub: `OAUTH_GITHUB_CLIENT_ID` / `OAUTH_GITHUB_CLIENT_SECRET`
   - Google: `OAUTH_GOOGLE_CLIENT_ID` / `OAUTH_GOOGLE_CLIENT_SECRET`
   - OIDC SSO: `OAUTH_OIDC_ISSUER` / `OAUTH_OIDC_CLIENT_ID` / `OAUTH_OIDC_CLIENT_SECRET`
2. **Enable it** via `oauth.github.enabled` / `oauth.google.enabled` /
   `oauth.oidc.enabled` (the super admin can toggle these through
   `PATCH /api/v1/admin/settings`).

- **CSRF-safe** — each login emits a random `state`, stored hashed in D1, and
  validated on the callback before the code is exchanged.
- **Account linking** — a provider identity is matched to an existing account by
  `oauth_accounts` or by email, otherwise a new account is created (username
  derived from the profile and de-duplicated).
- **Reuses auth sessions** — a successful login creates the same opaque session
  token the password/email flows use.
- **OIDC discovery** — the SSO provider discovers its endpoints from the
  issuer's `.well-known/openid-configuration`.

API routes: `GET /api/v1/auth/oauth/{provider}/start` returns the authorization
URL; `GET /api/v1/auth/oauth/{provider}/callback` completes the flow and
redirects back to the validated `returnTo`.

## analytics

Optional visit analytics built on pre-aggregated daily counters rather than raw
event rows. It owns the `analytics_daily(day, metric, post_id, count)` table;
`schema + repository + settings` only, with HTTP routes in the API layer.

- **Disabled by default** — `analytics.enabled` gates the public recording
  endpoint via `GET /api/v1/site` capability `analytics.enabled`.
- **Recorded metrics** — `page_view` (site-wide, empty `post_id`) and
  `post_view` (published post id). Recording is rate limited per user/IP using
  the core write limiter (`analytics.record`, 60 events / 10 minutes).
- **Single-statement rollups** — increments use
  `INSERT ... ON CONFLICT DO UPDATE SET count = count + 1`, so storage grows
  with days × posts, not traffic.
- **Admin summary** — the super admin reads totals, a zero-filled daily series,
  and the top ten viewed posts over 1–365 UTC days; post titles are resolved at
  read time and are `null` for posts no longer published.
- **Retention** — rollups are kept indefinitely for now; an automatic purge is
  still a follow-up (`docs/TODO.md`).
