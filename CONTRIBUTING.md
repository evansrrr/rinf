# Contributing to rinf

Thank you for your interest in contributing. This document defines the
development workflow and conventions used across the project.

> All development — code, commits, branches, issues, and pull requests — is
> conducted in **English**.

## Getting started

```bash
git clone https://github.com/<your-org>/rinf.git
cd rinf
pnpm install
pnpm dev
```

See [`docs/PLAN.md`](./docs/PLAN.md) for architecture and the plugin contract.

## Branching model

We use a **trunk-based** workflow:

- `main` is always deployable and protected.
- All changes go through short-lived feature branches and a pull request.
- Branch naming: `<type>/<short-description>`, e.g. `feat/auth-plugin`,
  `fix/post-timestamps`, `docs/plugin-contract`.

## Commit conventions

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <summary>
```

Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`,
`chore`, `style`.

Examples:

```
feat(core): add plugin registry and event bus
feat(auth): introduce GitHub OAuth login
fix(posts): sort posts by creation date descending
docs(plan): update roadmap milestones
```

## Pull requests

1. Keep PRs focused on a single change.
2. Reference a related issue when one exists.
3. Ensure `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` pass.
4. Update documentation when you change the module contract or public API, and
   run `pnpm openapi` to regenerate `docs/api/openapi.json` when routes or
   contracts change.
5. Request a review and respond to feedback.

## Issues

Use the provided templates:

- **Bug report** — describe steps to reproduce, expected vs. actual behavior,
  and environment.
- **Feature request** — describe the problem, the proposed solution, and
  alternatives considered.

## Code style

- TypeScript, strict mode.
- ESLint + Prettier are configured at the repo root.
- Prefer named exports; avoid default exports for modules.
- Write self-documenting code; comment only non-obvious intent.

## Release process

Releases follow [SemVer](https://semver.org/). See the maintenance section in
[`docs/PLAN.md`](./docs/PLAN.md).
