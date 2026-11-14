# rinf — Project Plan

> Status: **Phase 5 (moderation) — complete; basic forum capabilities (post/comment edit + report review), Markdown editor, and OAuth/SSO plugins done** · Last updated: 2026-11-12

## 1. Overview

rinf is an open-source, self-hostable community platform for schools — forum,
bulletin board, and confession wall — designed to run entirely on the
Cloudflare free tier. Its defining property is a **plugin-first** architecture:
the minimal installable system supports only *posting*, while authentication,
comments, moderation, admin identity, GitHub integration, QQ bot, analytics,
and levels are all optional plugins.

### Goals

- Deliver a lightweight, fast, simple, beautiful, and reliable community system
  for school students.
- Run at zero hosting cost on Cloudflare's free tier (Workers, Pages, D1, R2,
  Cron Triggers, Workers AI).
- Keep a tiny, stable core with a clean plugin contract so features are added
  independently and non-disruptively.

### Non-goals

- Not a Rails/Docker monolith like [forem](https://github.com/forem/forem); we
  do not reuse forem code (it is AGPL and coupled to PostgreSQL/Redis/
  Elasticsearch). We only take inspiration from the DEV aesthetic.
- Not a runtime (hot-swappable) plugin loader; plugins are wired at build time
  for simplicity and reliability.

## 2. Principles

1. **Lightweight & fast** — serverless-only, minimal dependencies.
2. **Simple & beautiful** — a clean UI inspired by DEV / forem.
3. **Plugin-first** — the core is intentionally small; features are plugins.
4. **Free to run** — zero hosting cost within Cloudflare's free tier.
5. **Reliable** — compile-time modularity, strong typing, no runtime plugin
   isolation complexity.

## 3. Framework decision

**Chosen: React Router 7 (Remix).**

Rationale:

- A forum is an *application* (forms, comments, moderation, admin, gamification)
  rather than a content site. React Router 7 provides SSR plus full client
  interactivity with a mature data-loading and form-action model.
- Plugin **UI slots** (injecting a comment section, admin panels, level badges)
  map naturally onto React's component model and React Router's nested routes.
  Astro's island model would require a separate island mount per slot.
- A single Workers application serves both SSR and API, the simplest Cloudflare
  deployment.
- dev.to is itself migrating to Preact (React family), so its aesthetic maps
  directly onto React components.

**Alternative: Astro.** Choose Astro if you want zero-JS-by-default, static-first
pages and accept an island per interactive feature. Better for read-heavy,
content-first sites; a full forum leans app-like, favoring React Router 7.
Switching would only affect `apps/web` and the client-side slot mechanism; the
core and plugin contract are unaffected.

## 4. Architecture

### 4.1 Core vs. plugins

The **core** owns only:

- The `posts` data model (create / list / read).
- The **plugin registry**, **event bus**, **permission** skeleton, and
  **settings** store.

Everything else is a plugin. Because the core knows nothing about users,
posts are anonymous by default; the `auth` plugin later introduces users,
sessions, and authorship via its own migration and by subscribing to the
`post.created` event.

### 4.2 Plugin contract

A plugin lives in `packages/plugins/<name>` and implements:

```ts
interface Plugin {
  id: string
  name: string
  version: string
  init(ctx: PluginContext): void | Promise<void>
}

interface PluginContext {
  db: D1Database
  hooks: Hooks                        // subscribe / emit events
  registerRoute(r: Route): void       // server API routes
  registerPermission(p: Permission): void
  registerSchema(sql: string): void   // D1 migration SQL
  registerSlot(s: Slot): void         // client UI slot
  settings: SettingsStore
}
```

### 4.3 Event bus / hooks

The core emits domain events; plugins subscribe without touching core code:

| Event | Emitted when |
|-------|--------------|
| `post.created` | a post is created |
| `post.updated` | a post is edited |
| `post.deleted` | a post is removed |
| `post.published` | a post passes moderation |

### 4.4 Permissions

The core defines permission points; plugins register and enforce them:

| Permission | Owner |
|------------|-------|
| `post:create` | core |
| `post:read` | core |
| `post:delete` | core |
| `post:moderate` | moderation plugin |
| `user:manage` | admin plugin |
| `comment:create` | comments plugin |

### 4.5 UI slots

The core layout exposes named slots; plugins register components into them:

- `post.card.footer` — e.g. comment count, reactions
- `post.page.bottom` — comment section
- `navigation` — nav entries
- `user.menu` — profile menu items
- `settings.panel` — settings sections
- `admin.dashboard` — admin widgets

### 4.6 Data model (core)

```sql
CREATE TABLE posts (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  content      TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'published', -- published | pending | hidden
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
```

The `auth` plugin later adds `users`, `sessions`, and an `author_id` column on
`posts` (nullable, backfilled for anonymous posts).

## 5. Repository structure

```
rinf/
├── apps/
│   └── web/                  # React Router 7 app (deployable Workers app)
├── packages/
│   ├── core/                 # posts model, plugin registry, event bus, permissions, settings
│   ├── ui/                   # shared forem-style design system (Tailwind)
│   └── plugins/
│       ├── auth/             # later
│       ├── comments/         # later
│       ├── moderation/       # later
│       ├── admin/            # later
│       ├── github/           # later
│       ├── qq/               # later
│       ├── analytics/        # later
│       └── levels/           # later
├── docs/
├── .github/
│   ├── workflows/ci.yml
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE.md
├── README.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```

Tooling: **pnpm workspaces**, **TypeScript** (strict), **ESLint** + **Prettier**,
**Vitest** for tests. (Turborepo is optional and may be added later if the
monorepo grows.)

## 6. Roadmap

| Phase | Scope | Outcome |
|-------|-------|---------|
| **0. Setup** | Repo scaffolding, docs, CI, license | Installable foundation |
| **1. Core MVP** | Monorepo + core (posts) + `apps/web` create/list/read + D1 + deploy | Minimal system: posting only |
| **2. UI polish** | forem/DEV aesthetic (compare with dev.to via browser), responsive, a11y | Production-quality look |
| **3. auth** | users, sessions, GitHub OAuth, anonymous-posting toggle | Identity foundation |
| **4. comments** | threaded comments on posts | Discussion |
| **5. moderation** | pre-publication review queue, reports, post/comment deletion | Confession-wall flow |
| **6. admin** | RBAC: identity groups, fixed permission catalog, super-admin dashboard | Governance |
| **7. integrations** | github, qq bot, analytics, levels | Ecosystem & gamification |

Plugin dependency order: `auth` → `comments`, `moderation`, `admin`, `levels`;
`github`, `qq`, `analytics` are largely independent.

## 7. Development workflow

- **Trunk-based** development on `main` with short-lived branches.
- **Conventional Commits** for commit messages.
- **English only** for code, commits, branches, issues, and PRs.
- CI on every push/PR: lint, typecheck, test, build; deploy to Cloudflare on
  `main`.
- Local browser debugging (Edge) is used to compare against dev.to during UI
  work.

## 8. Maintenance plan

### License

- **GNU AGPL-3.0** — see [`LICENSE`](../LICENSE).

### Versioning & releases

- [SemVer](https://semver.org/): `vMAJOR.MINOR.PATCH` (e.g. `v0.1.0`).
- The project is pre-1.0, so `0.x` carries no stability guarantees; the plugin
  contract may still change between minors.
- **Slow release cadence**: releases are cut when a milestone is stable, not on
  a fixed schedule. Pre-releases (`v0.1.0-rc.0`) may be tagged for testing.
- Releases are tagged on GitHub with an auto-generated changelog from
  Conventional Commits.
- Breaking changes to the plugin contract bump `MINOR` while in `0.x`, and
  `MAJOR` after `1.0.0`.

### Dependencies

- Automated dependency updates via Dependabot with grouped PRs
  (`.github/dependabot.yml`): minor and patch bumps land as one weekly PR, majors
  arrive individually.
- Monthly review of outdated packages; pin critical deps.

### Security

- Dependency scanning (Dependabot alerts, `npm audit` / `pnpm audit`).
- CodeQL static analysis in CI (`.github/workflows/codeql.yml`).
- Secrets live only in Cloudflare environment variables; `.env` is git-ignored.
- Security disclosures via private report and a coordinated disclosure note.

### Deployment

- `main` is deployed by CI after lint, typecheck, tests and build pass
  (`.github/workflows/ci.yml`). Deploys are serialised and never cancelled
  mid-flight.
- Requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.
  Absent token → the job logs a notice and skips, so forks stay green.
- Schema is applied idempotently at startup, so a deploy needs no migration step.

### Community

- Issue templates (bug / feature) and a PR template.
- `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` are enforced.
- A documentation site (optional, later) for install and plugin-authoring guides.

### Health metrics

- Keep core dependencies minimal; every new dependency requires justification.
- CI must stay green on `main`; flaky tests are fixed before merge.
- Track issue/PR response time and keep the backlog triaged.

## 9. Risks & open questions

| Risk | Mitigation |
|------|------------|
| Free-tier limits (100k req/day, D1 5GB) | Fine for school scale; document upgrade path |
| Custom domain cost (~$1-2/yr) | Use free `*.pages.dev` subdomain, or a cheap domain |
| Official QQ bot requires entity verification & limited to group/channel | Acceptable; cannot post to personal QZone (a NapCat/OneBot plugin could be added later if ever needed) |
| Framework swap (React Router 7 ↔ Astro) | Isolated to `apps/web`; core/plugin contract unaffected |

## 10. Definition of done (MVP)

The MVP (Phase 1) is complete when a fresh clone can:

1. `pnpm install && pnpm dev` and run locally.
2. Create, list, and read posts backed by D1.
3. Deploy to Cloudflare via CI on `main`.
4. Pass lint, typecheck, and tests in CI.
