import { describe, expect, it } from "vitest";

/**
 * Structural checks over the route modules.
 *
 * The rules below are invariants we cannot afford to lose silently when a route
 * is added or refactored: every mutating action must pass the CSRF gate, and
 * privileged areas must go through their guard. A unit test cannot prove a route
 * is correct, but it can prove nobody forgot the door.
 *
 * Sources are pulled in as raw text through Vite, so this file needs no
 * filesystem access and runs in the same transform pipeline as the app.
 */

const sources = import.meta.glob("../app/routes/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const routes = Object.entries(sources).map(([path, source]) => ({
  relative: path.replace("../app/routes/", ""),
  source,
}));

const withAction = routes.filter((route) => /export async function action\b/.test(route.source));

describe("every mutating action passes the CSRF gate", () => {
  it("finds the actions it is meant to check", () => {
    // Guards against this suite silently passing because the glob broke.
    expect(routes.length).toBeGreaterThan(30);
    expect(withAction.length).toBeGreaterThanOrEqual(20);
  });

  it("calls requireCsrf in every action", () => {
    const offenders = withAction
      .filter((route) => !route.source.includes("requireCsrf("))
      .map((route) => route.relative);

    expect(offenders).toEqual([]);
  });

  it("never reads the body directly, which would bypass the gate", () => {
    const offenders = withAction
      .filter((route) => /await request\.formData\(\)/.test(route.source))
      .map((route) => route.relative);

    expect(offenders).toEqual([]);
  });
});

describe("privileged areas go through their guard", () => {
  it("admin routes use requireSuperAdmin", () => {
    const adminRoutes = withAction.filter((route) => route.relative.startsWith("admin/"));

    expect(adminRoutes.length).toBeGreaterThan(0);
    const offenders = adminRoutes
      .filter((route) => !route.source.includes("requireSuperAdmin("))
      .map((route) => route.relative);

    expect(offenders).toEqual([]);
  });

  it("moderation routes use requireModerator", () => {
    const moderationRoutes = withAction.filter((route) =>
      route.relative.startsWith("moderation")
    );

    expect(moderationRoutes.length).toBeGreaterThan(0);
    const offenders = moderationRoutes
      .filter((route) => !route.source.includes("requireModerator("))
      .map((route) => route.relative);

    expect(offenders).toEqual([]);
  });
});

describe("module boundaries", () => {
  it("keeps every page title coming from the dictionary", () => {
    // `pageMeta` takes a message key; a literal title would silently stay
    // untranslated, which is exactly the regression this catches.
    const offenders = routes
      .filter((route) => /pageMeta\("/.test(route.source))
      .filter((route) => /pageMeta\("[^"]*[A-Z][a-z]+ [a-z]/.test(route.source))
      .map((route) => route.relative);

    expect(offenders).toEqual([]);
  });
});
