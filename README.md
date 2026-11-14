# rinf

A lightweight, fast, and modular community platform for schools — forum, bulletin board, and confession wall — built to run entirely on the Cloudflare free tier.

> **Status:** pre-alpha — the posting core, account system (auth), comments, moderation, admin/RBAC, Markdown editor, and OAuth/SSO login are implemented. QQ bot, analytics, and levels are upcoming modules.

## What is rinf?

rinf is an open-source, self-hostable community system designed for school students. It combines three familiar forms in one codebase:

- **Forum / bulletin board** — public boards, posts, and tags
- **Confession wall (表白墙)** — anonymous posting with pre-publication review

The platform is a **modular monolith**: a small core that owns posting, plus separate packages for everything else. Authentication, comments, moderation, admin identity, GitHub integration, QQ bot, analytics, and levels each live in their own package and are wired in at build time. There is no runtime plugin loading and no third-party extension contract — see [Architecture](docs/PLAN.md#4-architecture).

## Principles

- **Lightweight & fast** — runs entirely on serverless (Cloudflare Workers, D1, R2)
- **Simple & beautiful** — a clean UI inspired by the DEV / forem aesthetic
- **Modular** — a tiny core; every feature beyond posting is its own package
- **Free to run** — zero hosting cost on Cloudflare's free tier
- **Reliable** — compile-time composition, strong typing, no runtime loading

## Stack

| Layer | Choice |
|-------|--------|
| Framework | React Router 7 (Remix) — single Workers app (SSR + API) |
| Database | Cloudflare D1 (SQLite) |
| Storage | Cloudflare R2 |
| Scheduling | Cloudflare Cron Triggers |
| AI moderation | Cloudflare Workers AI (optional) |
| Styling | Tailwind CSS |

## Project structure

```
rinf/
├── apps/
│   └── web/                 # React Router 7 application (deployable Workers app)
├── packages/
│   ├── core/                # data model, module registry, permissions, settings
│   ├── ui/                  # shared UI components (forem-style design system)
│   └── plugins/             # feature modules (auth, comments, admin, ...)
├── docs/
├── .github/
├── README.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```

## Getting started

Prerequisites: Node.js 20+, [pnpm](https://pnpm.io) 12+. The exact pnpm version is
pinned in `package.json` under `packageManager`; enable Corepack (`corepack enable`)
and the right version is used automatically, locally and in CI.

```bash
pnpm install    # install dependencies
pnpm dev        # start the local dev server
pnpm build      # production build
pnpm test       # unit tests
pnpm typecheck  # type checking
pnpm lint       # linting
```

The web app stores data in a Cloudflare D1 database bound as `DB`:

1. Sign in to Cloudflare: `wrangler login`.
2. `cd apps/web && wrangler d1 create rinf` to create the database.
3. Copy the returned `database_id` into `apps/web/wrangler.jsonc`.
4. `pnpm deploy` to ship to Cloudflare Workers.

All tables (posts, users, sessions, comments, roles, reports, …) are created
idempotently at startup by each module's schema, so no manual migration step is
required. The `apps/web/migrations/` directory is retained only for
pre-existing deployments and is kept idempotent.

### Continuous deployment

`.github/workflows/ci.yml` verifies every push and pull request (lint, typecheck,
tests, production build). On `main`, a second job deploys with
[`cloudflare/wrangler-action`](https://github.com/cloudflare/wrangler-action)
once the verification job passes.

Configure two repository secrets to enable it:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Token with the *Edit Cloudflare Workers* template |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID from the Cloudflare dashboard |

Without `CLOUDFLARE_API_TOKEN` the deploy job logs a notice and exits successfully,
so forks and fresh clones stay green. The storage binding is optional: a
deployment with no `r2_buckets` entry simply has no avatar uploads, and the field
is hidden.

Dependency updates arrive through Dependabot (`.github/dependabot.yml`): minor and
patch bumps are grouped into a single weekly PR, majors come one at a time.
`codeql.yml` runs the standard JavaScript/TypeScript analysis on pushes, PRs and a
weekly schedule.

### Super admin

The deployer boots the admin dashboard with environment credentials (set once
as Worker secrets, then sign in with them on the login page):

```bash
wrangler secret put RINF_ADMIN_USERNAME   # e.g. admin
wrangler secret put RINF_ADMIN_PASSWORD   # e.g. a strong password
```

### Custom domain

To serve the app on your own domain (added as a zone in the same Cloudflare
account), add a `routes` entry to `apps/web/wrangler.jsonc`:

```jsonc
"routes": [
  { "pattern": "forum.example.com", "custom_domain": true }
]
```

Wrangler creates the DNS record and the TLS certificate automatically on the
next `pnpm deploy`. Enabling a custom domain disables the `*.workers.dev` URL
unless `workers_dev` is explicitly set to `true`.

Optional capabilities (feature-flagged in the `auth` module):

- **Avatars** — create an R2 bucket (`wrangler r2 bucket create rinf-avatars`); it is
  bound as `AVATARS` in `wrangler.jsonc`. Avatars are compressed client-side with a
  selectable tier (small / medium / large).
- **Email verification codes** — set the Resend secret
  (`wrangler secret put RESEND_API_KEY`, plus optional `RESEND_FROM`). Without a key,
  verification codes are logged to the console for local testing.
- **OAuth / SSO login** — configure a provider's client credentials as Worker
  secrets (`OAUTH_GITHUB_CLIENT_ID`/`SECRET`, `OAUTH_GOOGLE_CLIENT_ID`/`SECRET`, or
  `OAUTH_OIDC_ISSUER`/`CLIENT_ID`/`SECRET`), then enable it under **Admin → Settings**
  (`oauth.github.enabled`, `oauth.google.enabled`, `oauth.oidc.enabled`). All
  providers are disabled by default. The OAuth redirect URI is
  `https://<your-domain>/auth/oauth/<provider>/callback`.
- **Markdown editor** — enable under **Admin → Settings** (`markdown.enabled`) to
  author and render posts and comments as Markdown; disabled by default.

## Documentation

- [Project plan](./docs/PLAN.md) — architecture, roadmap, and maintenance plan
- [Contributing](./CONTRIBUTING.md) — development workflow and conventions
- [Code of Conduct](./CODE_OF_CONDUCT.md)

## License

[GNU AGPL-3.0](./LICENSE)
