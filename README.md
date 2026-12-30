# rinf

A lightweight, fast, and modular community **backend** for schools — forum,
bulletin board, and confession wall — built to run entirely on the Cloudflare
free tier.

> **Status:** pre-alpha backend API (`v1`). The repository now ships only the
> backend Worker, its feature modules, shared contracts, and API documentation.
> Frontend design is owned by the deployer: build any UI you like against the
> documented API.

## Backend-only by design

rinf exposes a stable JSON API under `/api/v1` (OpenAPI 3.1) and serves no
HTML pages. That keeps the backend small and lets you use any frontend stack,
design system, and hosting provider you prefer.

- **Building a frontend?** Read the
  [AI Frontend Integration Guide](docs/ai/FRONTEND_GUIDE.md), written for both
  developers and AI coding assistants. It covers origins/CORS, cookies and
  CSRF, every auth flow, content and moderation flows, admin screens, error
  handling, and a reference TypeScript client.
- **Machine-readable contract:** [`docs/api/openapi.json`](docs/api/openapi.json),
  also served live at `GET /api/v1/openapi.json`.
- **Quick orientation for LLMs:** [`llms.txt`](llms.txt).

## What the backend provides

- **Site capabilities** — `GET /api/v1/site` returns effective feature flags
  so frontends adapt without hard-coding admin settings.
- **Posts** — public feed, search, create/edit/delete, anonymous posting,
  pre-publication review, soft delete with author appeal.
- **Comments** — one-level replies, anonymous commenting option, edit/delete
  with author/post-author/moderator permissions.
- **Accounts** — username + password, optional email verification codes
  (login, bind email, password reset), optional OAuth/SSO (GitHub, Google,
  generic OpenID Connect), profile fields, avatar uploads to R2, session
  management, account deletion.
- **Engagement** — idempotent likes, bookmarks, subscriptions, and in-app
  notifications.
- **Moderation** — report queue, pending-post review queue, appeals queue.
- **Administration** — roles (identity groups), fixed permission catalog,
  role membership, user listing, site settings, and dashboard summary for the
  deployer-managed super admin.

## Stack

| Layer | Choice |
| --- | --- |
| Runtime | Cloudflare Workers |
| HTTP / OpenAPI | Hono + `@hono/zod-openapi` |
| Validation / contracts | Zod (`packages/contracts`) |
| Database | Cloudflare D1 (SQLite) |
| Storage | Cloudflare R2 (optional, avatars) |
| Email | Resend (optional, verification codes) |
| OAuth / SSO | GitHub, Google, OpenID Connect (optional) |
| Tooling | pnpm workspaces, TypeScript (strict), ESLint, Prettier, Vitest |

## Project structure

```
rinf/
├── apps/
│   └── api/                 # Cloudflare Worker: /api/v1 JSON API + /avatars
├── packages/
│   ├── contracts/           # Zod DTOs, error codes, OpenAPI schemas
│   ├── core/                # posts model, module registry, settings, rate limits
│   └── plugins/             # feature modules (auth, comments, admin, ...)
├── docs/
│   ├── ai/FRONTEND_GUIDE.md # frontend integration guide for AI assistants
│   ├── api/openapi.json     # generated OpenAPI 3.1 document
│   └── PLAN.md              # architecture, module layout, roadmap
├── llms.txt
├── .github/
├── README.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```

`packages/plugins/*` are **modules, not runtime plugins**: they are workspace
packages compiled into the Worker at build time, each owning its tables and
data layer. There is no runtime plugin loading. See
[Architecture](docs/PLAN.md#4-architecture).

## Getting started

Prerequisites: Node.js 22.5+ (`node:sqlite` in the API tests requires it), [pnpm](https://pnpm.io) 12+. The exact pnpm version
is pinned in `package.json` under `packageManager`; enable Corepack
(`corepack enable`) and the right version is used automatically, locally and
in CI.

```bash
pnpm install    # install dependencies
pnpm dev        # start the local API Worker (wrangler dev)
pnpm test       # unit and API integration tests
pnpm typecheck  # type checking
pnpm lint       # linting
pnpm build      # bundle check (wrangler deploy --dry-run)
pnpm openapi    # regenerate docs/api/openapi.json from the routes
```

The local Worker listens on the URL printed by Wrangler (default
`http://localhost:8787`). Try `GET http://localhost:8787/api/v1/site` or
`GET http://localhost:8787/api/v1/openapi.json`.

For local secrets and configuration, copy the example to `apps/api/.dev.vars`
(git-ignored) and adjust as needed:

```bash
cp apps/api/.dev.vars.example apps/api/.dev.vars
```

The example documents `RINF_PUBLIC_ORIGIN`, `RINF_ALLOWED_ORIGINS`,
`RINF_COOKIE_SAMESITE`, super-admin credentials, Resend email delivery, and the
optional OAuth/SSO providers.

## Configuration and deployment

The API Worker stores data in a Cloudflare D1 database bound as `DB`; R2
binding `AVATARS` is optional.

1. Sign in to Cloudflare: `wrangler login`.
2. Create the D1 database: `cd apps/api && wrangler d1 create rinf`.
3. Copy the returned `database_id` into `apps/api/wrangler.jsonc`.
4. Create the optional avatar bucket: `wrangler r2 bucket create rinf-avatars`
   (or remove the `r2_buckets` entry from `apps/api/wrangler.jsonc` to disable
   avatar uploads).
5. Set the required Worker variables/secrets (see below).
6. Run `pnpm deploy` (or `cd apps/api && pnpm deploy`) to ship to Cloudflare
   Workers.

All tables (posts, users, sessions, comments, roles, reports, notifications,
settings, ...) are created idempotently at startup when accounts are enabled,
so no manual migration step is required. `apps/api/migrations/0001_init.sql` is
retained only for pre-existing deployments that used
`wrangler d1 migrations apply`; it is idempotent.

### Worker variables and secrets

| Name | Kind | Purpose |
| --- | --- | --- |
| `RINF_SITE_NAME` | var | Site name in `GET /api/v1/site`. Defaults to `rinf`. |
| `RINF_PUBLIC_ORIGIN` | var | Canonical public API origin; used for absolute avatar URLs and OAuth callbacks. |
| `RINF_ALLOWED_ORIGINS` | var | Exact comma/space-separated frontend origins allowed by CORS, mutations, and OAuth `returnTo`. No wildcards. |
| `RINF_COOKIE_SAMESITE` | var | `lax` (default, same-site) or `none` (cross-site mode, always `Secure`; HTTPS required). |
| `RINF_ADMIN_USERNAME` | secret | Deployer-managed super-admin username. |
| `RINF_ADMIN_PASSWORD` | secret | Deployer-managed super-admin password. |
| `RESEND_API_KEY` | secret | Optional Resend API key for verification-code emails. Without it codes are logged server-side. |
| `RESEND_FROM` | var/secret | Optional sender address for verification emails. |
| `OAUTH_GITHUB_CLIENT_ID` / `_SECRET` | secret | GitHub OAuth credentials. |
| `OAUTH_GOOGLE_CLIENT_ID` / `_SECRET` | secret | Google OAuth credentials. |
| `OAUTH_OIDC_ISSUER` / `_CLIENT_ID` / `_SECRET` | secret | Generic OpenID Connect SSO credentials. |

Set variables in `apps/api/wrangler.jsonc` (e.g. under `vars`) or the
Cloudflare dashboard, and secrets with `wrangler secret put <NAME>` from
`apps/api`.

### Frontend and CORS

The API is designed for a separately deployed frontend. The recommended setup
is **same-site**: serve the frontend on the same origin as the API (or proxy
`/api/*` and `/avatars/*` to the Worker), which keeps the session cookie
first-party under `SameSite=Lax`.

For a separate frontend origin:

1. Add its exact origin to `RINF_ALLOWED_ORIGINS`, e.g.
   `RINF_ALLOWED_ORIGINS=https://forum.example.com`.
2. Set `RINF_COOKIE_SAMESITE=none` so cookies are sent cross-site (both sites
   must use HTTPS; some browsers block third-party cookies).
3. Configure the frontend API client with the API origin and always include
   credentials per the [Frontend Guide](docs/ai/FRONTEND_GUIDE.md).

### Continuous deployment

`.github/workflows/ci.yml` verifies pull requests and pushes to `main` (lint,
typecheck, tests, Worker bundle check). On `main`, a second job deploys
`apps/api` with
[`cloudflare/wrangler-action`](https://github.com/cloudflare/wrangler-action)
once the verification job passes.

Configure two repository secrets to enable it:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Token with the *Edit Cloudflare Workers* template |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID from the Cloudflare dashboard |

Without `CLOUDFLARE_API_TOKEN` the deploy job logs a notice and exits
successfully, so forks and fresh clones stay green.

Dependency updates arrive through Dependabot (`.github/dependabot.yml`): minor
and patch bumps are grouped into a single weekly PR, majors come one at a
time. `codeql.yml` runs the standard JavaScript/TypeScript analysis on pushes,
PRs and a weekly schedule.

### Super admin

The deployer bootstraps the super admin with Worker secrets, then signs in
through `POST /api/v1/auth/login` with those credentials:

```bash
cd apps/api
wrangler secret put RINF_ADMIN_USERNAME   # e.g. admin
wrangler secret put RINF_ADMIN_PASSWORD   # e.g. a strong password
```

The super admin bypasses role permissions and can manage roles, users,
settings, and moderation. Privileged operations are all exposed under
`/api/v1/admin` and `/api/v1/moderation`; see the
[Frontend Guide](docs/ai/FRONTEND_GUIDE.md#7-moderation-and-administration).

### Custom domain

To serve the API on your own domain (added as a zone in the same Cloudflare
account), add a `routes` entry to `apps/api/wrangler.jsonc`:

```jsonc
"routes": [
  { "pattern": "api.example.com", "custom_domain": true }
]
```

Wrangler creates the DNS record and TLS certificate automatically on the next
deploy. Enabling a custom domain disables the `*.workers.dev` URL unless
`workers_dev` is explicitly set to `true`. Set `RINF_PUBLIC_ORIGIN` to the
canonical HTTPS origin, e.g. `https://api.example.com`.

### Optional capabilities

Most feature toggles are managed at runtime by the super admin via
`PATCH /api/v1/admin/settings` (see the [Frontend Guide](docs/ai/FRONTEND_GUIDE.md#super-admin-endpoints-viewerissuperadmin)).
Environment-dependent setup:

- **Avatars** — create an R2 bucket
  (`wrangler r2 bucket create rinf-avatars`); it is bound as `AVATARS` in
  `apps/api/wrangler.jsonc`. Uploads are accepted through
  `POST /api/v1/me/avatar` (JPEG/PNG/WebP, max 2 MB, detected by file
  signature) and served from `/avatars/<key>` with immutable caching. Without
  the binding, uploads are disabled and `capabilities.auth.profile.avatarUpload`
  is `false`. Client-side compression is a frontend concern.
- **Email verification codes** — set `RESEND_API_KEY` (plus optional
  `RESEND_FROM`). Without a key, codes are logged to the Worker console for
  local testing. Enable email login via the admin settings API
  (`auth.credential.email`) and verify Resend sender/domain setup.
- **OAuth / SSO login** — configure a provider's client credentials as Worker
  secrets, then enable it via admin settings (`oauth.github`, `oauth.google`,
  `oauth.oidc`). Register the callback URL with the provider:
  `https://<api-origin>/api/v1/auth/oauth/<provider>/callback`. All providers
  are disabled by default; `/api/v1/site` reports each provider's `ready`
  status.
- **Markdown** — enable `markdown.enabled` to render post and comment HTML as
  safe Markdown; disabled by default. The API returns both raw `content` and
  rendered `contentHtml`.
- **Analytics** — enable `analytics.enabled` (default off) to let frontends
  record `page_view` and `post_view` events via `POST /api/v1/analytics/views`.
  Events are rate limited and aggregated into a daily rollup table
  (`analytics_daily`). The super admin reads totals, a zero-filled daily series,
  and top viewed posts from `GET /api/v1/admin/analytics?days=30`.
- **Pre-publication review** — enable `moderation.prePublishReview` to hold new
  posts (and author edits) as `pending` until a moderator approves them.
- **Anonymous mode** — `auth.enabled` is a deployment-level setting stored in
  D1 (`settings` key `auth.enabled`, default `true`) and is intentionally not
  writable through the admin API. Set it directly in D1 after the schema has
  been initialized if you want a deployment with accounts completely disabled.
  `GET /api/v1/site` reports the effective state.

## Documentation

- [AI Frontend Integration Guide](docs/ai/FRONTEND_GUIDE.md) — build a frontend
  against this API (for developers and AI coding assistants)
- [OpenAPI document](docs/api/openapi.json) — full API reference; live at
  `/api/v1/openapi.json`
- [llms.txt](llms.txt) — concise machine-oriented project map
- [Project plan](docs/PLAN.md) — architecture, module layout, and roadmap
- [Contributing](CONTRIBUTING.md) — development workflow and conventions
- [Code of Conduct](CODE_OF_CONDUCT.md)

## License

[GNU AGPL-3.0](./LICENSE)
