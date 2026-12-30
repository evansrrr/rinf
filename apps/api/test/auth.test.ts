import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSqliteD1,
  createTestEnv,
  FRONTEND_ORIGIN,
  jsonOf,
  login,
  registerUser,
  setDbSetting,
  TestClient,
} from "./helpers";

describe("auth and account API", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => {
    vi.unstubAllGlobals();
    db?.close();
  });

  it("registers, reports the session, signs out, and signs back in", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));

    const user = await registerUser(client, "alice", "password123", {
      displayName: "Alice",
      bio: "Hello",
    });
    expect(user.username).toBe("alice");
    expect(client.cookies.get("rinf_session")).toBeTruthy();

    const session = await client.request("GET", "/api/v1/auth/session");
    const sessionBody = await jsonOf(session);
    expect(sessionBody.viewer.user.username).toBe("alice");
    expect(sessionBody.viewer.user.displayName).toBe("Alice");
    expect(sessionBody.viewer.permissions).toContain("post:create");
    expect(sessionBody.viewer.isSuperAdmin).toBe(false);

    const duplicate = await client.request("POST", "/api/v1/auth/register", {
      json: { username: "Alice", password: "password123" },
    });
    expect(duplicate.status).toBe(409);
    expect((await jsonOf(duplicate)).error.code).toBe("username_taken");

    const logout = await client.request("POST", "/api/v1/auth/logout");
    expect(logout.status).toBe(200);
    expect(client.cookies.get("rinf_session")).toBeUndefined();

    const afterLogout = await client.request("GET", "/api/v1/auth/session");
    expect((await jsonOf(afterLogout)).viewer.user).toBeNull();

    const wrong = await client.request("POST", "/api/v1/auth/login", {
      json: { username: "alice", password: "not-the-password" },
    });
    expect(wrong.status).toBe(401);
    expect((await jsonOf(wrong)).error.code).toBe("invalid_credentials");

    const good = await login(client, "alice", "password123");
    expect(good.viewer.user.username).toBe("alice");
    expect(client.cookies.get("rinf_session")).toBeTruthy();
  });

  it("reads and updates the account profile", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    await registerUser(client, "bob", "password123");

    const me = await client.request("GET", "/api/v1/me");
    expect(me.status).toBe(200);
    const meBody = await jsonOf(me);
    expect(meBody.user.username).toBe("bob");
    expect(meBody.hasPassword).toBe(true);
    expect(meBody.email).toBeNull();

    const updated = await client.request("PATCH", "/api/v1/me/profile", {
      json: { displayName: " Bobby ", bio: "Bio text" },
    });
    expect(updated.status).toBe(200);
    const updatedBody = await jsonOf(updated);
    expect(updatedBody.user.displayName).toBe("Bobby");
    expect(updatedBody.bio).toBe("Bio text");

    const profile = await client.request("GET", "/api/v1/users/bob");
    expect(profile.status).toBe(200);
    const profileBody = await jsonOf(profile);
    expect(profileBody.user.displayName).toBe("Bobby");
    expect(profileBody.isOwnProfile).toBe(true);

    const cleared = await client.request("PATCH", "/api/v1/me/profile", {
      json: { displayName: null, bio: "" },
    });
    const clearedBody = await jsonOf(cleared);
    expect(clearedBody.user.displayName).toBe("bob");
    expect(clearedBody.bio).toBeNull();

    const missing = await client.request("GET", "/api/v1/users/nobody");
    expect(missing.status).toBe(404);
  });

  it("changes passwords and manages sessions", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db);
    const first = new TestClient(env);
    const second = new TestClient(env);
    await registerUser(first, "carol", "password123");
    await login(second, "carol", "password123");

    const sessions = await first.request("GET", "/api/v1/me/sessions");
    const sessionsBody = await jsonOf(sessions);
    expect(sessionsBody.items).toHaveLength(2);
    expect(sessionsBody.items.filter((s: { current: boolean }) => s.current)).toHaveLength(1);

    const wrongCurrent = await first.request("POST", "/api/v1/me/password", {
      json: { currentPassword: "wrong-password", newPassword: "newpassword123" },
    });
    expect(wrongCurrent.status).toBe(400);
    expect((await jsonOf(wrongCurrent)).error.code).toBe("password_incorrect");

    const changed = await first.request("POST", "/api/v1/me/password", {
      json: { currentPassword: "password123", newPassword: "newpassword123" },
    });
    expect(changed.status).toBe(200);

    // The caller's session is kept; the other session is revoked.
    expect((await first.request("GET", "/api/v1/me")).status).toBe(200);
    expect((await second.request("GET", "/api/v1/me")).status).toBe(401);

    const other = new TestClient(env);
    const oldLogin = await other.request("POST", "/api/v1/auth/login", {
      json: { username: "carol", password: "password123" },
    });
    expect(oldLogin.status).toBe(401);
    const newLogin = await other.request("POST", "/api/v1/auth/login", {
      json: { username: "carol", password: "newpassword123" },
    });
    expect(newLogin.status).toBe(200);

    const revoke = await first.request("DELETE", "/api/v1/me/sessions");
    expect(revoke.status).toBe(200);
    expect((await other.request("GET", "/api/v1/me")).status).toBe(401);
  });

  it("deletes an account only with an exact username confirmation", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    await registerUser(client, "dave", "password123");

    const mismatch = await client.request("DELETE", "/api/v1/me", {
      json: { confirm: "Dave" },
    });
    expect(mismatch.status).toBe(400);
    expect((await jsonOf(mismatch)).error.code).toBe("confirm_mismatch");

    const deleted = await client.request("DELETE", "/api/v1/me", {
      json: { confirm: "dave" },
    });
    expect(deleted.status).toBe(200);
    expect(client.cookies.get("rinf_session")).toBeUndefined();
    expect((await client.request("GET", "/api/v1/auth/session")).status).toBe(200);
    const session = await client.request("GET", "/api/v1/auth/session");
    expect((await jsonOf(session)).viewer.user).toBeNull();
  });

  it("validates OAuth returnTo destinations and redirects failures safely", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, {
      RINF_ADMIN_USERNAME: "admin",
      RINF_ADMIN_PASSWORD: "admin-password-123",
      OAUTH_GITHUB_CLIENT_ID: "client-id",
      OAUTH_GITHUB_CLIENT_SECRET: "client-secret",
    });
    const admin = new TestClient(env);
    const adminLogin = await login(admin, "admin", "admin-password-123");
    expect(adminLogin.viewer.isSuperAdmin).toBe(true);

    const enable = await admin.request("PATCH", "/api/v1/admin/settings", {
      json: { oauth: { github: true } },
    });
    expect(enable.status).toBe(200);

    const client = new TestClient(env);
    const evil = await client.request(
      "GET",
      "/api/v1/auth/oauth/github/start?returnTo=%2F%2Fevil.example%2Fsteal"
    );
    expect(evil.status).toBe(200);
    const evilBody = await jsonOf(evil);
    expect(evilBody.authorizeUrl).toMatch(/^https:\/\/github\.com\/login\/oauth\/authorize\?/);

    const latest = db.raw
      .prepare("SELECT redirect_to FROM oauth_states ORDER BY rowid DESC LIMIT 1")
      .get() as { redirect_to: string };
    expect(latest.redirect_to).toBe("/");

    const allowed = await client.request(
      "GET",
      "/api/v1/auth/oauth/github/start?returnTo=https%3A%2F%2Ffrontend.test%2Fposts%2F1"
    );
    expect(allowed.status).toBe(200);
    const allowedRow = db.raw
      .prepare("SELECT redirect_to FROM oauth_states ORDER BY rowid DESC LIMIT 1")
      .get() as { redirect_to: string };
    expect(allowedRow.redirect_to).toBe(`${FRONTEND_ORIGIN}/posts/1`);

    // The flow's state is bound to the initiating browser's HttpOnly cookie.
    const boundStart = await client.request("GET", "/api/v1/auth/oauth/github/start");
    expect(boundStart.status).toBe(200);
    expect(client.cookies.get("rinf_oauth_state")).toBeTruthy();
    const boundState = new URL((await jsonOf(boundStart)).authorizeUrl).searchParams.get("state");
    expect(boundState).toBeTruthy();
    const attacker = new TestClient(env);
    const hijacked = await attacker.request(
      "GET",
      `/api/v1/auth/oauth/github/callback?code=abc&state=${boundState}`
    );
    expect(hijacked.status).toBe(302);
    expect(hijacked.headers.get("Location")).toBe(
      `${FRONTEND_ORIGIN}/login?error=invalid_state`
    );

    const callback = await client.request(
      "GET",
      "/api/v1/auth/oauth/github/callback?code=abc&state=not-valid"
    );
    expect(callback.status).toBe(302);
    expect(callback.headers.get("Location")).toBe(
      `${FRONTEND_ORIGIN}/login?error=invalid_state`
    );

    const missingCode = await client.request("GET", "/api/v1/auth/oauth/github/callback");
    expect(missingCode.status).toBe(302);
    expect(missingCode.headers.get("Location")).toBe(
      `${FRONTEND_ORIGIN}/login?error=missing_code`
    );
  });

  it("rejects password login when password credentials are disabled", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db);
    const client = new TestClient(env);
    await registerUser(client, "alice", "password123");
    setDbSetting(db, "auth.credential.password", "false");

    const site = await jsonOf(await client.request("GET", "/api/v1/site"));
    expect(site.capabilities.auth.passwordLogin).toBe(false);

    const attempt = await client.request("POST", "/api/v1/auth/login", {
      json: { username: "alice", password: "password123" },
    });
    expect(attempt.status).toBe(403);
    expect((await jsonOf(attempt)).error.code).toBe("feature_disabled");
  });

  it("rotates the deployer-managed super-admin password and revokes old sessions", async () => {
    db = createSqliteD1();
    const firstEnv = createTestEnv(db, {
      RINF_ADMIN_USERNAME: "admin",
      RINF_ADMIN_PASSWORD: "first-admin-password",
    });
    const oldSession = new TestClient(firstEnv);
    const first = await login(oldSession, "admin", "first-admin-password");
    expect(first.viewer.isSuperAdmin).toBe(true);
    expect((await oldSession.request("GET", "/api/v1/me")).status).toBe(200);

    const rotatedEnv = createTestEnv(db, {
      RINF_ADMIN_USERNAME: "admin",
      RINF_ADMIN_PASSWORD: "rotated-admin-password",
    });
    const attacker = new TestClient(rotatedEnv);
    const stalePassword = await attacker.request("POST", "/api/v1/auth/login", {
      json: { username: "admin", password: "first-admin-password" },
    });
    expect(stalePassword.status).toBe(401);
    // The old password must not fall through to the stored database hash.
    expect((await jsonOf(stalePassword)).error.code).toBe("invalid_credentials");

    const rotated = new TestClient(rotatedEnv);
    const fresh = await login(rotated, "admin", "rotated-admin-password");
    expect(fresh.viewer.isSuperAdmin).toBe(true);
    expect((await oldSession.request("GET", "/api/v1/me")).status).toBe(401);
  });

  it("demotes and revokes super admins when admin credentials are only partially configured", async () => {
    db = createSqliteD1();
    const fullEnv = createTestEnv(db, {
      RINF_ADMIN_USERNAME: "admin",
      RINF_ADMIN_PASSWORD: "admin-password-123",
    });
    const admin = new TestClient(fullEnv);
    await login(admin, "admin", "admin-password-123");
    expect((await admin.request("GET", "/api/v1/admin")).status).toBe(200);

    const partialEnv = createTestEnv(db, { RINF_ADMIN_USERNAME: "admin" });
    const probe = new TestClient(partialEnv);
    const loginResponse = await probe.request("POST", "/api/v1/auth/login", {
      json: { username: "admin", password: "admin-password-123" },
    });
    // The old password still opens the normal account, but without super-admin rights.
    expect(loginResponse.status).toBe(200);
    expect((await jsonOf(loginResponse)).viewer.isSuperAdmin).toBe(false);
    expect((await admin.request("GET", "/api/v1/admin")).status).toBe(401);
  });

  it("rate limits repeated failed logins and blocks password login while limited", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db);
    await registerUser(new TestClient(env), "alice", "password123");
    const attacker = new TestClient(env);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await attacker.request("POST", "/api/v1/auth/login", {
        json: { username: "alice", password: "wrong-password" },
      });
      expect(response.status).toBe(401);
    }

    const limited = await attacker.request("POST", "/api/v1/auth/login", {
      json: { username: "alice", password: "wrong-password" },
    });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
    const body = await jsonOf(limited);
    expect(body.error.code).toBe("rate_limited");
    expect(body.error.details.retryAfterSeconds).toBeGreaterThan(0);

    // The limit applies before credentials are checked, even for the correct password.
    const blocked = await attacker.request("POST", "/api/v1/auth/login", {
      json: { username: "alice", password: "password123" },
    });
    expect(blocked.status).toBe(429);
  });

  it("completes OAuth sign-in, links repeat logins, and reports exchange failures", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, {
      RINF_ADMIN_USERNAME: "admin",
      RINF_ADMIN_PASSWORD: "admin-password-123",
      OAUTH_GITHUB_CLIENT_ID: "client-id",
      OAUTH_GITHUB_CLIENT_SECRET: "client-secret",
    });
    const admin = new TestClient(env);
    await login(admin, "admin", "admin-password-123");
    const enable = await admin.request("PATCH", "/api/v1/admin/settings", {
      json: { oauth: { github: true } },
    });
    expect(enable.status).toBe(200);

    const jsonResponse = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === "https://github.com/login/oauth/access_token") {
        return jsonResponse({ access_token: "gho_test_token" });
      }
      if (url === "https://api.github.com/user") {
        return jsonResponse({
          id: 424242,
          login: "octocat",
          name: "The Octocat",
          avatar_url: "https://avatars.example/octocat.png",
        });
      }
      if (url === "https://api.github.com/user/emails") {
        return jsonResponse([{ email: "octocat@example.com", primary: true, verified: true }]);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", mockFetch);

    const browser = new TestClient(env);
    const start = await browser.request(
      "GET",
      "/api/v1/auth/oauth/github/start?returnTo=%2Fposts%2F42"
    );
    expect(start.status).toBe(200);
    const state = new URL((await jsonOf(start)).authorizeUrl).searchParams.get("state");
    expect(state).toBeTruthy();

    const callback = await browser.request(
      "GET",
      `/api/v1/auth/oauth/github/callback?code=valid-code&state=${state}`
    );
    expect(callback.status).toBe(302);
    expect(callback.headers.get("Location")).toBe("/posts/42");
    expect(browser.cookies.get("rinf_session")).toBeTruthy();

    const session = await jsonOf(await browser.request("GET", "/api/v1/auth/session"));
    expect(session.viewer.user).toMatchObject({
      username: "octocat",
      displayName: "The Octocat",
      avatarUrl: "https://avatars.example/octocat.png",
    });
    const firstUserId = session.viewer.user.id;

    const replay = await browser.request(
      "GET",
      `/api/v1/auth/oauth/github/callback?code=valid-code&state=${state}`
    );
    expect(replay.status).toBe(302);
    expect(replay.headers.get("Location")).toBe(`${FRONTEND_ORIGIN}/login?error=invalid_state`);

    // A second browser signs in with the same provider identity and lands on the same account.
    const second = new TestClient(env);
    const startAgain = await second.request(
      "GET",
      "/api/v1/auth/oauth/github/start?returnTo=%2Fgallery"
    );
    const secondState = new URL((await jsonOf(startAgain)).authorizeUrl).searchParams.get("state");
    const secondCallback = await second.request(
      "GET",
      `/api/v1/auth/oauth/github/callback?code=valid-code&state=${secondState}`
    );
    expect(secondCallback.status).toBe(302);
    expect(secondCallback.headers.get("Location")).toBe("/gallery");
    const secondSession = await jsonOf(await second.request("GET", "/api/v1/auth/session"));
    expect(secondSession.viewer.user.id).toBe(firstUserId);

    // A failed token exchange redirects to the login error page without setting a session.
    mockFetch.mockImplementation(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === "https://github.com/login/oauth/access_token") {
        return jsonResponse({ error: "bad_verification_code" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    const failed = new TestClient(env);
    const failedStart = await failed.request("GET", "/api/v1/auth/oauth/github/start");
    const failedState = new URL((await jsonOf(failedStart)).authorizeUrl).searchParams.get(
      "state"
    );
    const failedCallback = await failed.request(
      "GET",
      `/api/v1/auth/oauth/github/callback?code=bad-code&state=${failedState}`
    );
    expect(failedCallback.status).toBe(302);
    expect(failedCallback.headers.get("Location")).toBe(
      `${FRONTEND_ORIGIN}/login?error=exchange_failed`
    );
    expect(failed.cookies.get("rinf_session")).toBeUndefined();
  });
});
