# Plugins

Optional feature plugins live here, one directory per plugin. The minimal
installable system ships **no** plugins — only the core posting feature.

Planned plugins (each is a workspace package under `packages/plugins/`):

| Plugin | Purpose | Depends on | Status |
|--------|---------|------------|--------|
| `auth` | users, sessions, password login, OAuth connector abstraction, anonymous-posting toggle | — | in progress |
| `comments` | threaded comments on posts | `auth` | planned |
| `moderation` | pre-publication review queue, reports | `auth` | planned |
| `admin` | role/permission identity system | `auth` | planned |
| `github` | GitHub OAuth connector | `auth` | planned |
| `qq` | official QQ open-platform bot | — | planned |
| `analytics` | visit and engagement statistics | — | planned |
| `levels` | gamification / levels | `auth` | planned |

### auth

The account system is a feature-flag-driven plugin: `username` is the only
mandatory field, and every other capability (nickname, bio, avatar, user page,
credential method, OAuth connector, anonymous posting) is toggled by a
`SettingsStore` key under the `auth.*` namespace. Credentials are modelled as a
strategy/connector abstraction, so GitHub/Google OAuth drop in without touching
the login flow. Sessions are opaque tokens stored in D1; passwords are hashed
with WebCrypto PBKDF2-SHA256.

Each plugin implements the `Plugin` interface exported by `@rinf/core` and is
wired into the app's plugin registry at build time.
