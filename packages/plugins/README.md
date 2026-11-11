# Plugins

Optional feature plugins live here, one directory per plugin. The minimal
installable system ships **no** plugins — only the core posting feature.

Planned plugins (each is a workspace package under `packages/plugins/`):

| Plugin | Purpose | Depends on | Status |
|--------|---------|------------|--------|
| `auth` | users, sessions, password + email-code login, avatar upload, edit profile, OAuth connector abstraction, anonymous-posting toggle | — | done |
| `comments` | threaded comments on posts | `auth` | done |
| `moderation` | pre-publication review queue, reports | `auth` | planned |
| `admin` | role/permission identity system | `auth` | planned |
| `github` | GitHub OAuth connector | `auth` | planned |
| `qq` | official QQ open-platform bot | — | planned |
| `analytics` | visit and engagement statistics | — | planned |
| `levels` | gamification / levels | `auth` | planned |

Each plugin implements the `Plugin` interface exported by `@rinf/core` and is
wired into the app's plugin registry at build time.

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

## comments

Threaded comments on posts, rendered as top-level comments plus one level of
replies. Authorship is resolved through the `auth` plugin's user resolver.
Comments require sign-in by default, toggleable via `comments.allow_anonymous`.
