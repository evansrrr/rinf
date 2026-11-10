# Plugins

Optional feature plugins live here, one directory per plugin. The minimal
installable system ships **no** plugins — only the core posting feature.

Planned plugins (each is a workspace package under `packages/plugins/`):

| Plugin | Purpose | Depends on |
|--------|---------|------------|
| `auth` | users, sessions, GitHub OAuth, anonymous-posting toggle | — |
| `comments` | threaded comments on posts | `auth` |
| `moderation` | pre-publication review queue, reports | `auth` |
| `admin` | role/permission identity system | `auth` |
| `github` | GitHub profile integration | `auth` |
| `qq` | official QQ open-platform bot | — |
| `analytics` | visit and engagement statistics | — |
| `levels` | gamification / levels | `auth` |

Each plugin implements the `Plugin` interface exported by `@rinf/core` and is
wired into the app's plugin registry at build time.
