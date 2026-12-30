import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSqliteD1,
  createTestEnv,
  jsonOf,
  login,
  registerUser,
  setDbSetting,
  TestClient,
} from "./helpers";

function codeFromLogs(lines: string[], email: string, purpose: string): string {
  const marker = `— ${purpose} code for ${email}: `;
  const line = [...lines].reverse().find((entry) => entry.includes(marker));
  if (!line) throw new Error(`No verification code logged for ${purpose}/${email}`);
  return line.slice(line.indexOf(marker) + marker.length).trim().slice(0, 6);
}

describe("email verification flows", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => {
    vi.restoreAllMocks();
    db?.close();
  });

  it("supports email-code login, email binding, password reset, and request rate limits", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db);
    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    });

    const client = new TestClient(env);
    // First request boots the schema; email login is off by default.
    await client.request("GET", "/api/v1/site");

    const disabled = await client.request("POST", "/api/v1/auth/verification/request", {
      json: { email: "new.user@example.com", purpose: "login" },
    });
    expect(disabled.status).toBe(403);
    expect((await jsonOf(disabled)).error.code).toBe("feature_disabled");

    setDbSetting(db, "auth.credential.email", "true");
    // Keep the email-minute limit generous while exercising three different
    // purposes, then tighten it for the rate-limit assertion.
    setDbSetting(db, "auth.verification.email_minute_max", "10");

    const invalidEmail = await client.request("POST", "/api/v1/auth/verification/request", {
      json: { email: "not-an-email", purpose: "login" },
    });
    expect(invalidEmail.status).toBe(400);

    const sent = await client.request("POST", "/api/v1/auth/verification/request", {
      json: { email: "New.User@Example.com", purpose: "login" },
    });
    expect(sent.status).toBe(200);
    expect(await jsonOf(sent)).toEqual({ ok: true });
    const loginCode = codeFromLogs(logs, "new.user@example.com", "login");

    const wrongCode = loginCode === "000000" ? "111111" : "000000";
    const badCode = await client.request("POST", "/api/v1/auth/email/login", {
      json: { email: "new.user@example.com", code: wrongCode },
    });
    expect(badCode.status).toBe(400);
    expect((await jsonOf(badCode)).error.code).toBe("invalid_code");

    const emailLogin = await client.request("POST", "/api/v1/auth/email/login", {
      json: { email: "new.user@example.com", code: loginCode },
    });
    expect(emailLogin.status).toBe(200);
    const loginBody = await jsonOf(emailLogin);
    expect(loginBody.viewer.user.username).toBe("newuser");
    expect(client.cookies.get("rinf_session")).toBeTruthy();

    const me = await jsonOf(await client.request("GET", "/api/v1/me"));
    expect(me.email).toBe("new.user@example.com");
    expect(me.hasPassword).toBe(false);

    const reused = await client.request("POST", "/api/v1/auth/email/login", {
      json: { email: "new.user@example.com", code: loginCode },
    });
    expect(reused.status).toBe(400);
    expect((await jsonOf(reused)).error.code).toBe("invalid_code");

    // Bind an email to a password account.
    const alice = new TestClient(env);
    await registerUser(alice, "alice", "password123");
    const anonymousBind = await new TestClient(env).request(
      "POST",
      "/api/v1/auth/verification/request",
      { json: { email: "alice@example.com", purpose: "bind_email" } }
    );
    expect(anonymousBind.status).toBe(401);

    const bindRequest = await alice.request("POST", "/api/v1/auth/verification/request", {
      json: { email: "alice@example.com", purpose: "bind_email" },
    });
    expect(bindRequest.status).toBe(200);
    const bindCode = codeFromLogs(logs, "alice@example.com", "bind_email");
    const bound = await alice.request("POST", "/api/v1/me/email", {
      json: { email: "alice@example.com", code: bindCode },
    });
    expect(bound.status).toBe(200);
    expect((await jsonOf(bound)).email).toBe("alice@example.com");

    // Password reset revokes every existing session.
    const otherSession = new TestClient(env);
    await login(otherSession, "alice", "password123");
    const resetRequest = await alice.request("POST", "/api/v1/auth/verification/request", {
      json: { email: "alice@example.com", purpose: "reset_password" },
    });
    expect(resetRequest.status).toBe(200);
    const resetCode = codeFromLogs(logs, "alice@example.com", "reset_password");
    const reset = await new TestClient(env).request("POST", "/api/v1/auth/password/reset", {
      json: { email: "alice@example.com", code: resetCode, newPassword: "newpassword456" },
    });
    expect(reset.status).toBe(200);
    expect((await alice.request("GET", "/api/v1/me")).status).toBe(401);
    expect((await otherSession.request("GET", "/api/v1/me")).status).toBe(401);

    const oldPassword = await new TestClient(env).request("POST", "/api/v1/auth/login", {
      json: { username: "alice", password: "password123" },
    });
    expect(oldPassword.status).toBe(401);
    const newPassword = await login(new TestClient(env), "alice", "newpassword456");
    expect(newPassword.viewer.user.username).toBe("alice");

    // Per-email verification request rate limit.
    setDbSetting(db, "auth.verification.email_minute_max", "1");
    const rateClient = new TestClient(env);
    const first = await rateClient.request("POST", "/api/v1/auth/verification/request", {
      json: { email: "rate@example.com", purpose: "login" },
    });
    expect(first.status).toBe(200);
    const limited = await rateClient.request("POST", "/api/v1/auth/verification/request", {
      json: { email: "rate@example.com", purpose: "login" },
    });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
    const limitedBody = await jsonOf(limited);
    expect(limitedBody.error.code).toBe("rate_limited");
    expect(limitedBody.error.details.retryAfterSeconds).toBeGreaterThan(0);
  });
});
