# rinf — Project Plan

> Status: **Backend API v1 — complete** · Last updated: 2026-12-30

## 1. Overview

rinf is an open-source, self-hostable community platform for schools — forum,
bulletin board, and confession wall — designed to run entirely on the
Cloudflare free tier.

The repository ships **only the backend**: a versioned JSON API with a live
OpenAPI document, plus feature modules compiled into one Cloudflare Worker.
Frontend design and hosting belong to the deployer. To make custom frontends
practical, the repository includes an AI-assistant-oriented integration guide
([`docs/ai/FRONTEND_GUIDE.md`](ai/FRONTEND_GUIDE.md)) and a root
[`llms.txt`](../llms.txt).

### Goals

- Deliver a lightweight, fast, reliable community backend for school students.
- Run at zero hosting cost on Cloudflare's free tier (Workers, D1, R2, optional
  Workers AI / Cron Triggers later).
- Keep a stable, well-documented API contract (`/api/v1`, OpenAPI 3.1) so any
  frontend stack can integrate.
- Keep a tiny, stable core with a one-way dependency into it, so features are
  added as separate packages.

### Non-goals

- Not a Rails/Docker monolith like [forem](https://github.com/forem/forem); we
  do not reuse forem code (it is AGPL and coupled to PostgreSQL/Redis/
  Elasticsearch). We only take inspiration from the DEV aesthetic where useful.
- Not a bundled frontend or design system. The previous React Router app and
  shared UI packages were removed once API parity was reached.
- Not a runtime (hot-swappable) extension loader; modules are wired at build
  time for simplicity and reliability.

## 2. Principles

1. **Lightweight & fast** — serverless-only, minimal dependencies.
2. **API-first** — every capability is reachable through the versioned JSON
   API; the frontend is replaceable.
3. **Modular** — the core is intentionally small; features are separate packages.
4. **Free to run** — zero hosting cost within Cloudflare's free tier.
5. **Reliable** — compile-time modularity, strong typing, stable error codes,
   integration tests.

## 3. Framework decision

**Chosen: Cloudflare Workers + Hono + `@hono/zod-openapi`.**

Rationale:

- Hono is tiny, runs natively on Workers, and has first-class middleware for
  CORS, context, and error handling.
- `@hono/zod-openapi` generates an OpenAPI 3.1 document from the same Zod
  schemas used for validation, so the human/AI documentation (
  `docs/api/openapi.json`) and runtime contract (`GET /api/v1/openapi.json`)
  cannot drift from the route definitions.
- Zod schemas live in a shared `packages/contracts` package, giving the backend
  and any TypeScript tooling one source of truth for DTOs and error codes.
- The frontend is deliberately not a framework decision of this repository.
  Deployers can use React, Vue, Svelte, plain HTML, or an AI coding assistant
  following [`docs/ai/FRONTEND_GUIDE.md`](ai/FRONTEND_GUIDE.md).

**Alternatives considered:**

- **React Router 7 SSR app serving UI + API in one Worker** — used in earlier
  phases; removed when the project moved to a backend-only API so frontend
  design could be owned by deployers.
- **Separate framework-specific API servers** — unnecessary complexity for a
  single Worker; Hono covers routing, validation, and OpenAPI generation.

## 4. Architecture

### 4.1 Core vs. modules

This is a **modular monolith**. There is no runtime plugin loading, no discovery,
and no public extension contract.

The **core** (`packages/core`) owns:

- The `posts` data model (create / list / read / search / soft delete).
- The post schema and the indexes that back it.
- Settings storage, D1 typing, permission types, write-budget rate limiting,
  image signature detection, and the small module registry.

Everything else lives in `packages/plugins/<name>`. The directory and package
names are historical and kept to avoid a rename that would touch every import
without changing behaviour; they are **modules**, not plugins.

A module is a workspace package that may depend on `@rinf/core` (never the other
way round) and owns its tables, repository layer, and tests. Modules are not
isolated from each other: `comments` reads `posts.author_id`, notifications are
called from the comment/like/moderation paths, and `admin` owns the permission
catalog the API checks against. That coupling is deliberate and visible in the
imports.

### 4.2 Module shape

A module lives in `packages/plugins/<name>` and exports an `RinfModule`:

```ts
interface RinfModule {
  id: string;
  name: string;
  version: string;
  init(ctx: ModuleContext): void | Promise<void>;
}

interface ModuleContext {
  db: D1DatabaseLike;
  registerSchema(sql: string): void; // DDL applied in registration order
}
```

That is the whole contract. The registry in `apps/api/src/services.ts` collects
DDL in registration order (`user_roles` references `users`) and rejects a
duplicate `id` loudly. HTTP/OpenAPI routes are files under
`apps/api/src/routes/<domain>.ts`, and shared DTOs are in `packages/contracts`.

All module schemas are installed at boot regardless of the current feature
flags, so a deployment can switch modes (for example, enabling `auth.enabled`
or `analytics.enabled` later) against the same database. Runtime behaviour
stays gated by the settings: when `auth.enabled` is false, account-dependent
endpoints and capabilities are disabled even though their tables exist, and
the deployment behaves as a pure-anonymous community with comments and
settings-gated analytics.

### 4.3 Cross-module work

There is no event bus. Cross-module work is a direct call from the route/service
layer: the comment route calls `notifyCommentCreated`, the moderation routes
call `notifyModerationDecision`, and the post route reads the mention of
permissions from the admin module. This keeps the call graph in the editor and
in `grep`.

### 4.4 Permissions

One source of truth: `PERMISSION_CATALOG` in `packages/plugins/admin`, plus
`DEFAULT_PERMISSIONS` for what every signed-in member holds. Roles grant
additional entries from that fixed catalog; the super admin implicitly holds all
of them. Enforcement happens in the route that owns the object, via
`requireSuperAdmin` / `requireModerator` / effective permission checks.

The catalog is deliberately not extensible at runtime: a permission that no route
checks is a lie in an admin UI.

### 4.5 API surface

All JSON endpoints live under `/api/v1`. Conventions:

- camelCase fields, ISO 8601 UTC timestamps, opaque string IDs.
- Stable error envelope `{ error: { code, message, details? } }`; error codes
  are a closed union in `packages/contracts`.
- Paginated lists `{ items, pagination: { page, pageSize, hasMore } }`.
- `GET /api/v1/site` exposes effective capabilities (`auth.*`, comments,
  markdown, moderation, uploads) so frontends never hard-code settings.
- Session auth uses HttpOnly cookies (`rinf_session`, plus `rinf_csrf` for
  double-submit CSRF). Mutations require an allowed `Origin`/`Referer` and a
  matching `X-CSRF-Token` header.
- CORS uses an exact allowlist (`RINF_ALLOWED_ORIGINS`) with credentials, never
  a wildcard. Same-site deployment is recommended; cross-site mode sets
  `RINF_COOKIE_SAMESITE=none` with `Secure` cookies.
- Idempotent relations use `PUT`/`DELETE` (`/like`, `/bookmark`,
  `/subscription`), not form-intent toggles.
- Post/comment content returns raw `content` plus sanitized server-rendered
  `contentHtml`; avatars are absolute URLs served from `/avatars/<key>`.

The full contract is in [`docs/api/openapi.json`](api/openapi.json), generated
by `pnpm openapi`, and served at runtime from `GET /api/v1/openapi.json`.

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

The `auth` module adds `users`, `sessions`, `author_id` (nullable, backfilled
for anonymous posts), verification/OAuth tables; `comments`, `admin`,
`engagement`, `notifications`, and `analytics` (`analytics_daily` rollups keyed
by `(day, metric, post_id)` with a `count`) add their own tables. All schema is
applied idempotently at boot (or from `apps/api/migrations` for pre-existing
deployments).

## 5. Repository structure

```
rinf/
├── apps/
│   └── api/                  # Cloudflare Worker: /api/v1 JSON API + /avatars
│       ├── migrations/       # legacy seed migration (runtime schema is canonical)
│       ├── scripts/          # OpenAPI generation
│       ├── src/              # app, routes, middleware, serializers, lib
│       └── test/             # SQLite-backed API integration tests
├── packages/
│   ├── contracts/            # Zod DTOs, error codes, OpenAPI schemas
│   ├── core/                 # posts model, settings, rate limits, module registry
│   └── plugins/              # auth, comments, admin, markdown, oauth, engagement, notifications, analytics
├── docs/
│   ├── ai/FRONTEND_GUIDE.md  # frontend integration guide for AI assistants
│   ├── api/openapi.json      # generated OpenAPI 3.1 document
│   └── PLAN.md
├── .github/
│   ├── workflows/ci.yml
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE.md
├── README.md
├── llms.txt
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```

Tooling: **pnpm workspaces**, **TypeScript** (strict), **ESLint** + **Prettier**,
**Vitest** for tests, **Wrangler** for local dev and deploy.

## 6. Roadmap

| Phase | Scope | Outcome |
| --- | --- | --- |
| **0. Setup** | Repo scaffolding, docs, CI, license | Installable foundation |
| **1. Core MVP** | Monorepo + core (posts) + D1 + deploy | Minimal system: posting only |
| **2. UI exploration** | forem/DEV-inspired UI experiments | Superseded by backend-only decision |
| **3. auth** | users, sessions, email/OAuth login, anonymous-posting toggle | Identity foundation |
| **4. comments** | one-level reply comments on posts | Discussion |
| **5. moderation** | pre-publication review queue, reports, appeals, post/comment deletion | Confession-wall flow |
| **6. admin** | RBAC: identity groups, fixed permission catalog, super-admin API | Governance |
| **7. API extraction** | Hono + OpenAPI Worker, `packages/contracts`, CSRF/CORS hardening, frontend removal, AI frontend guide | Backend-only v1 API |
| **8. integrations** | qq bot, analytics (shipped as `@rinf/plugin-analytics`), levels | Ecosystem & gamification |

Module dependency order: `auth` → `comments`, `moderation`, `admin`, `levels`;
`github`, `qq`, and `analytics` are largely independent.

## 7. Development workflow

- **Trunk-based** development on `main` with short-lived branches.
- **Conventional Commits** for commit messages.
- **English only** for code, commits, branches, issues, and PRs.
- CI on every push/PR: lint, typecheck, test, build (Worker bundle dry-run);
  deploy `apps/api` to Cloudflare on `main`.
- Run `pnpm openapi` whenever routes or contracts change and commit the updated
  `docs/api/openapi.json` so the AI guide and runtime document stay in sync.
- Frontend work happens outside this repository against the documented API; use
  [`docs/ai/FRONTEND_GUIDE.md`](ai/FRONTEND_GUIDE.md) as the integration spec.

## 8. Maintenance plan

### License

- **GNU AGPL-3.0** — see [`LICENSE`](../LICENSE).

### Versioning & releases

- [SemVer](https://semver.org/): `vMAJOR.MINOR.PATCH`.
- The API is versioned in the path (`/api/v1`). Additive fields are non-breaking;
  breaking changes require a new API version or a major release.
- **Slow release cadence**: releases are cut when a milestone is stable.

### Dependencies

- Automated dependency updates via Dependabot with grouped PRs
  (`.github/dependabot.yml`): minor and patch bumps land as one weekly PR, majors
  arrive individually.
- Monthly review of outdated packages; pin critical deps.
- Keep dependencies minimal: the frontend stack (React, React Router, Tailwind,
  UI/i18n packages) was removed with the frontend.

### Security

- Dependency scanning (Dependabot alerts, `pnpm audit`).
- CodeQL static analysis in CI (`.github/workflows/codeql.yml`).
- Secrets live only in Cloudflare environment variables; `.env`/`.dev.vars` are
  git-ignored.
- CSRF double-submit tokens + Origin/Referer checks on all mutations; exact CORS
  allowlist with credentials; HttpOnly session cookies; OAuth `returnTo`
  allowlist validation.
- Security disclosures via private report and a coordinated disclosure note.

### Deployment

- `main` is deployed by CI after lint, typecheck, tests and bundle checks pass
  (`.github/workflows/ci.yml`). Deploys are serialised and never cancelled
  mid-flight.
- Requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.
  Absent token → the job logs a notice and skips, so forks stay green.
- Schema is applied idempotently at startup, so a deploy needs no migration step.
- R2 (`AVATARS`) is optional; D1 (`DB`) is required.
- Documented deployment variables live in `README.md` and the Frontend Guide.

### Community

- Issue templates (bug / feature) and a PR template.
- `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` are enforced.
- API documentation is generated from contracts; the AI frontend guide is kept
  in sync with OpenAPI and tested by building a minimal frontend from the guide.

### Health metrics

- Keep core dependencies minimal; every new dependency requires justification.
- CI must stay green on `main`; flaky tests are fixed before merge.
- Track issue/PR response time and keep the backlog triaged.

## 9. Risks & open questions

| Risk | Mitigation |
| --- | --- |
| Free-tier limits (100k req/day, D1 5GB) | Fine for school scale; document upgrade path |
| API contract drift vs custom frontends | Contracts are shared and OpenAPI is generated; API tests cover parity; frontend guide is authoritative |
| Cross-site cookie blocking (frontend and API on different sites) | Recommend same-site deployment; document `SameSite=None; Secure` limitations and troubleshooting |
| Frontend security mistakes by deployers (XSS, CSRF) | Server-rendered sanitized `contentHtml`, HttpOnly cookies, CSRF/Origin enforcement, security guardrails in the frontend guide |
| Official QQ bot requires entity verification & limited to group/channel | Acceptable; cannot post to personal QZone (a NapCat/OneBot plugin could be added later if ever needed) |

## 10. Definition of done (API v1)

1. `pnpm install && pnpm dev` runs the API Worker locally.
2. `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` pass.
3. `GET /api/v1/site` and `GET /api/v1/openapi.json` are reachable and
   documented in `docs/api/openapi.json`.
4. Posts, comments, accounts, engagement, notifications, moderation, and admin
   flows all work through `/api/v1` with CSRF/CORS protection.
5. `docs/ai/FRONTEND_GUIDE.md` and `llms.txt` are sufficient to build a
   frontend without reading backend source code.
6. Deploying `apps/api` to Cloudflare works via CI on `main`.
