import { afterEach, describe, expect, it } from "vitest";
import {
  API_ORIGIN,
  createSqliteD1,
  createTestEnv,
  FRONTEND_ORIGIN,
  jsonOf,
  TestClient,
} from "./helpers";

describe("request security", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => db?.close());

  it("answers CORS preflight for allowlisted origins with credentials", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const response = await client.request("OPTIONS", "/api/v1/posts", {
      origin: FRONTEND_ORIGIN,
      headers: {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type, x-csrf-token",
      },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(FRONTEND_ORIGIN);
    expect(response.headers.get("Access-Control-Allow-Credentials")).toBe("true");
    expect(response.headers.get("Access-Control-Allow-Methods")).toContain("PATCH");
    expect(response.headers.get("Access-Control-Allow-Headers")).toContain("X-CSRF-Token");
  });

  it("rejects unlisted origins and never reflects them", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const response = await client.request("GET", "/api/v1/site", {
      origin: "https://evil.example",
    });
    expect(response.status).toBe(403);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    const body = await jsonOf(response);
    expect(body.error.code).toBe("origin_not_allowed");
  });

  it("requires Origin/Referer and a matching CSRF token on mutations", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const payload = { username: "alice", password: "password123" };

    const noOrigin = await client.request("POST", "/api/v1/auth/register", {
      json: payload,
      csrf: false,
      origin: null,
    });
    expect(noOrigin.status).toBe(403);
    expect((await jsonOf(noOrigin)).error.code).toBe("origin_not_allowed");

    await client.request("GET", "/api/v1/auth/csrf");
    const noToken = await client.request("POST", "/api/v1/auth/register", {
      json: payload,
      csrf: false,
    });
    expect(noToken.status).toBe(403);
    expect((await jsonOf(noToken)).error.code).toBe("csrf_failed");

    const wrongToken = await client.request("POST", "/api/v1/auth/register", {
      json: payload,
      csrf: false,
      headers: { "X-CSRF-Token": "not-the-token" },
    });
    expect(wrongToken.status).toBe(403);
    expect((await jsonOf(wrongToken)).error.code).toBe("csrf_failed");

    const ok = await client.request("POST", "/api/v1/auth/register", { json: payload });
    expect(ok.status).toBe(201);
    expect(ok.headers.get("Access-Control-Allow-Origin")).toBe(API_ORIGIN);
  });

  it("accepts an allowlisted cross-origin frontend", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const response = await client.request("POST", "/api/v1/auth/register", {
      json: { username: "crosssite", password: "password123" },
      origin: FRONTEND_ORIGIN,
    });
    expect(response.status).toBe(201);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(FRONTEND_ORIGIN);
    expect(response.headers.get("Access-Control-Allow-Credentials")).toBe("true");
  });

  it("maps schema validation failures to the stable error envelope", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const response = await client.request("POST", "/api/v1/auth/register", {
      json: { username: "ab", password: "short" },
    });
    expect(response.status).toBe(400);
    const body = await jsonOf(response);
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "password" }),
      ])
    );

    const page = await client.request("GET", "/api/v1/posts?page=0");
    expect(page.status).toBe(400);
    expect((await jsonOf(page)).error.code).toBe("validation_failed");
  });

  it("issues SameSite=Lax cookies by default and SameSite=None; Secure in cross-site mode", async () => {
    db = createSqliteD1();
    const lax = new TestClient(createTestEnv(db));
    const laxResponse = await lax.request("GET", "/api/v1/auth/csrf");
    const laxCookie = laxResponse.headers.get("Set-Cookie") ?? "";
    expect(laxCookie).toContain("rinf_csrf=");
    expect(laxCookie).toContain("HttpOnly");
    expect(laxCookie).toContain("SameSite=Lax");
    expect(laxCookie).not.toContain("Secure");

    const crossSite = new TestClient(
      createTestEnv(db, { RINF_COOKIE_SAMESITE: "none" })
    );
    const crossResponse = await crossSite.request("GET", "/api/v1/auth/csrf");
    const crossCookie = crossResponse.headers.get("Set-Cookie") ?? "";
    expect(crossCookie).toContain("SameSite=None");
    expect(crossCookie).toContain("Secure");
  });

  it("returns the JSON 404 envelope for unknown API routes", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const response = await client.request("GET", "/api/v1/does-not-exist");
    expect(response.status).toBe(404);
    const body = await jsonOf(response);
    expect(body.error.code).toBe("not_found");
  });

  it("returns 405 with an Allow header for a known path with an unsupported method", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const response = await client.request("DELETE", "/api/v1/site");
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET");
    expect((await jsonOf(response)).error.code).toBe("method_not_allowed");
  });

  it("documents per-operation security requirements in OpenAPI", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const document = await jsonOf(
      await client.request("GET", "/api/v1/openapi.json")
    );
    expect(document.security).toBeUndefined();
    expect(document.paths["/api/v1/posts"].get.security).toEqual([]);
    expect(document.paths["/api/v1/auth/login"].post.security).toEqual([
      { csrfToken: [] },
    ]);
    expect(document.paths["/api/v1/me"].get.security).toEqual([
      { sessionCookie: [] },
    ]);
    expect(document.paths["/api/v1/me/profile"].patch.security).toEqual([
      { sessionCookie: [], csrfToken: [] },
    ]);
  });
});
