# Feature modules

One directory per feature module. The minimal installable system ships **none** of
them — only the core posting feature in `packages/core` and `apps/web`.

These are **modules, not plugins**. The directory and package names are historical:
there is no runtime discovery, no hot-loading and no third-party extension
contract. A module is a workspace package that depends on `@rinf/core` in one
direction and owns its tables, routes and tests. Adding one means adding a package
and a line to the registry in `apps/web/app/plugins.server.ts`.

Modules (each is a workspace package under `packages/plugins/`):

| Module | Purpose | Depends on | Status |
|--------|---------|------------|--------|
| `auth` | users, sessions, password + email-code login, tunable rate limiting, avatar upload, edit profile, super admin, anonymous-posting toggle | — | done |
| `comments` | threaded comments on posts | `auth` | done |
| `admin` | RBAC: identity groups (roles), fixed permission catalog, user assignment, super-admin dashboard, pre-publication review, reports and appeals | `auth` | done |
| `markdown` | Markdown editor (with preview) and rendering for posts and comments | — | done |
| `oauth` | OAuth / SSO login (GitHub, Google, OpenID Connect), deployer-configured | `auth` | done |
| `engagement` | likes, bookmarks, subscriptions | `auth` | done |
| `notifications` | in-app notifications | `auth` | done |
| `qq` | official QQ open-platform bot | — | planned |
| `analytics` | visit and engagement statistics | — | planned |
| `levels` | gamification / levels | `auth` | planned |

## auth

The account system is a feature-flag-driven plugin: `username` is the only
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
- **Profile fields** (`auth.profile.nickname` / `.bio` / `.avatar`) — edit on the
  `/settings/profile` page.
- **Avatar upload** — stored in R2 (`AVATARS` binding), compressed client-side
  with a selectable tier (`auth.profile.avatar_compression`).
- **User page** (`auth.profile.user_page`) — public `/users/:username`.
- **Anonymous posting** (`auth.anonymous_posting`) — allow or require sign-in to
  post.
- **Master switch** (`auth.enabled`) — when disabled the account system is not
  registered and the site degrades to a pure-anonymous community.
- **Session management** — list active sessions and revoke individual sessions
  or all other devices from `/settings/sessions`.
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
  members; manage users from `/admin`.
- **Pre-publication review** (`moderation.pre_publish_review`, default off) —
  when enabled, new posts are held as `pending` until a `post:moderate` holder
  approves them in the `/moderation` queue.
- **Reports** — users report posts/comments; moderators resolve (remove the
  content) or dismiss reports from `/moderation/reports`.
- **Post/comment deletion** — soft-delete posts (`post:delete:own` / `:any`) and
  hard-delete comments (`comment:delete:own` / `:own_post` / `:any`), enforced
  through the RBAC permission check.

## comments

Threaded comments on posts, rendered as top-level comments plus one level of
replies. Authorship is resolved through the `auth` plugin's user resolver.
Comments require sign-in by default, toggleable via `comments.allow_anonymous`.
Comments can be deleted by their author, the post author (own post), or a
`comment:delete:any` / `comment:delete:own` holder.

## markdown

A capability plugin: it registers no schema, permissions, or routes. It
provides a Markdown renderer (`renderMarkdown` / `markdownToPlainText`), a
`MarkdownEditor` component with Write/Preview tabs, and the `markdown.enabled`
setting (default off). When disabled, the site keeps the plain-text editor and
verbatim rendering.

- **Safe by default** — the renderer uses `html: false` (raw HTML is escaped)
  and a link-protocol allowlist that blocks `javascript:`, `data:`, and other
  dangerous schemes, so rendered output is safe for `dangerouslySetInnerHTML`.
- **Server-side rendering** — post bodies and comment text are rendered on the
  server; card excerpts are reduced to plain text via `markdownToPlainText`.
- **Decoupled from comments** — the `comments` plugin accepts an optional
  `renderContent` / `EditorComponent` prop, so it never depends on `markdown`.

## oauth

OAuth / SSO login as an optional plugin. It implements the authorization-code
flow for three providers — GitHub, Google, and a generic OpenID Connect SSO —
all sharing one code path. Every provider is **disabled by default** and must be
turned on in two steps:

1. **Configure client credentials** via Worker environment variables:
   - GitHub: `OAUTH_GITHUB_CLIENT_ID` / `OAUTH_GITHUB_CLIENT_SECRET`
   - Google: `OAUTH_GOOGLE_CLIENT_ID` / `OAUTH_GOOGLE_CLIENT_SECRET`
   - OIDC SSO: `OAUTH_OIDC_ISSUER` / `OAUTH_OIDC_CLIENT_ID` / `OAUTH_OIDC_CLIENT_SECRET`
2. **Enable it** via `oauth.github.enabled` / `oauth.google.enabled` /
   `oauth.oidc.enabled` (the super admin can toggle these under `/admin/settings`).

- **CSRF-safe** — each login emits a random `state`, stored hashed in D1, and
  validated on the callback before the code is exchanged.
- **Account linking** — a provider identity is matched to an existing account by
  `oauth_accounts` or by email, otherwise a new account is created (username
  derived from the profile and de-duplicated).
- **Reuses auth sessions** — a successful login creates the same opaque session
  token the password/email flows use.
- **OIDC discovery** — the SSO provider discovers its endpoints from the
  issuer's `.well-known/openid-configuration`.

Routes: `GET /auth/oauth/:provider` starts the flow; `GET /auth/oauth/:provider/callback`
completes it.
