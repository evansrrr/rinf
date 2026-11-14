# rinf — Project Plan

> Status: **Phase 5 (moderation) — complete; basic forum capabilities (post/comment edit + report review), Markdown editor, and OAuth/SSO modules done** · Last updated: 2026-11-15

## 1. Overview

rinf is an open-source, self-hostable community platform for schools — forum,
bulletin board, and confession wall — designed to run entirely on the
Cloudflare free tier. Its defining property is a **small core with feature
modules**: the minimal installable system supports only *posting*, while
authentication, comments, moderation, admin identity, GitHub integration, QQ bot,
analytics, and levels are separate packages wired in at build time.

### Goals

- Deliver a lightweight, fast, simple, beautiful, and reliable community system
  for school students.
- Run at zero hosting cost on Cloudflare's free tier (Workers, Pages, D1, R2,
  Cron Triggers, Workers AI).
- Keep a tiny, stable core with a one-way dependency into it, so features are
  added as separate packages.

### Non-goals

- Not a Rails/Docker monolith like [forem](https://github.com/forem/forem); we
  do not reuse forem code (it is AGPL and coupled to PostgreSQL/Redis/
  Elasticsearch). We only take inspiration from the DEV aesthetic.
- Not a runtime (hot-swappable) extension loader; modules are wired at build time
  for simplicity and reliability.

## 2. Principles

1. **Lightweight & fast** — serverless-only, minimal dependencies.
2. **Simple & beautiful** — a clean UI inspired by DEV / forem.
3. **Modular** — the core is intentionally small; features are separate packages.
4. **Free to run** — zero hosting cost within Cloudflare's free tier.
5. **Reliable** — compile-time modularity, strong typing, no runtime module
   isolation complexity.

## 3. Framework decision

**Chosen: React Router 7 (Remix).**

Rationale:

- A forum is an *application* (forms, comments, moderation, admin, gamification)
  rather than a content site. React Router 7 provides SSR plus full client
  interactivity with a mature data-loading and form-action model.
- The forum is one composition of shared components — a post card that also shows
  a comment count, a post page with a comment section below it. React Router's
  nested routes express that directly, with no slot registry in between.
- A single Workers application serves both SSR and API, the simplest Cloudflare
  deployment.
- dev.to is itself migrating to Preact (React family), so its aesthetic maps
  directly onto React components.

**Alternative: Astro.** Choose Astro if you want zero-JS-by-default, static-first
pages and accept an island per interactive feature. Better for read-heavy,
content-first sites; a full forum leans app-like, favoring React Router 7.
Switching would only affect `apps/web` and the client-side slot mechanism; the
core and module boundaries are unaffected.

## 4. Architecture

### 4.1 Core vs. modules

This is a **modular monolith**. There is no runtime plugin loading, no discovery,
and no public extension contract — the earlier design notes described one, but it
was never built, and that gap is now closed in the honest direction instead of the
aspirational one.

The **core** (`packages/core`) owns:

- The `posts` data model (create / list / read / search).
- The post schema and the indexes that back it.
- Settings storage, D1 typing, permission types, and the small module registry.

Everything else lives in `packages/plugins/<name>`. The directory and package
names are historical and kept to avoid a rename that would touch every import
without changing behaviour; they are **modules**, not plugins.

A module is a workspace package that may depend on `@rinf/core` (never the other
way round) and owns its own tables, routes, and tests. Modules are not isolated
from each other: `comments` reads `posts.author_id`, `notifications` is called
from the comment action, `admin` owns the permission catalog the whole app checks
against. That coupling is deliberate and visible in the imports, which is the
point of a modular monolith over a plugin system.

### 4.2 Module shape

A module lives in `packages/plugins/<name>` and implements:

```ts
interface RinfModule {
  id: string
  name: string
  version: string
  init(ctx: ModuleContext): void | Promise<void>
}

interface ModuleContext {
  db: D1Database
  registerSchema(sql: string): void   // DDL applied in registration order
}
```

That is the whole contract. The registry does exactly two things: it collects DDL
in registration order (order matters — `user_roles` references `users`) and it
rejects a duplicate `id` loudly. Routes are files under `apps/web/app/routes`,
permissions come from the admin catalog, and UI is ordinary React composition.

### 4.3 Cross-module work

There is no event bus. Earlier plans described one (`post.created` and friends,
with `auth` subscribing to attach authorship), but nothing ever emitted or
subscribed, and the coupling it was meant to hide is a foreign key.

Cross-module work is a direct call: the comment action calls
`notifyCommentCreated`, the post page calls `userPermissions`. This keeps the
call graph in the editor and in `grep`. Introduce events only when a second
consumer appears for the same signal — until then a bus is an indirection with no
reader.

### 4.4 Permissions

One source of truth: `PERMISSION_CATALOG` in `packages/plugins/admin`, plus
`DEFAULT_PERMISSIONS` for what every signed-in member holds. Roles grant
additional entries from that fixed catalog; the super admin implicitly holds all
of them. Enforcement happens in the route or action that owns the object, via
`requireSuperAdmin` / `requireModerator` / `userHasPermission`.

The catalog is deliberately not extensible at runtime: a permission that no route
checks is a lie in an admin UI.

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

The `auth` module later adds `users`, `sessions`, and an `author_id` column on
`posts` (nullable, backfilled for anonymous posts).

## 5. Repository structure

```
rinf/
├── apps/
│   └── web/                  # React Router 7 app (deployable Workers app)
├── packages/
│   ├── core/                 # posts model, module registry, permissions, settings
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

Module dependency order: `auth` → `comments`, `moderation`, `admin`, `levels`;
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
- The project is pre-1.0, so `0.x` carries no stability guarantees; the module
  interface may still change between minors.
- **Slow release cadence**: releases are cut when a milestone is stable, not on
  a fixed schedule. Pre-releases (`v0.1.0-rc.0`) may be tagged for testing.
- Releases are tagged on GitHub with an auto-generated changelog from
  Conventional Commits.
- Breaking changes to the module interface bump `MINOR` while in `0.x`, and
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
- A documentation site (optional, later) for install and module-authoring guides.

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
| Framework swap (React Router 7 ↔ Astro) | Isolated to `apps/web`; core and modules unaffected |

## 10. Definition of done (MVP)

The MVP (Phase 1) is complete when a fresh clone can:

1. `pnpm install && pnpm dev` and run locally.
2. Create, list, and read posts backed by D1.
3. Deploy to Cloudflare via CI on `main`.
4. Pass lint, typecheck, and tests in CI.
