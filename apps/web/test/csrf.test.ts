import { describe, expect, it } from "vitest";
import { CSRF_COOKIE, csrfCookie, generateCsrfToken, requireCsrf, verifyCsrf } from "../app/lib/csrf";

function requestWith(cookie: string | null, form: Record<string, string> = {}): Request {
  const body = new FormData();
  for (const [key, value] of Object.entries(form)) body.set(key, value);

  const headers: Record<string, string> = {};
  if (cookie !== null) headers.Cookie = cookie;

  return new Request("http://test.local/action", { method: "POST", body, headers });
}

describe("verifyCsrf", () => {
  it("accepts a form field that matches the cookie", async () => {
    const token = generateCsrfToken();
    const request = requestWith(`${CSRF_COOKIE}=${token}`);

    expect(verifyCsrf(request, formDataWith(token))).toBe(true);
  });

  it("rejects a mismatched token", async () => {
    const request = requestWith(`${CSRF_COOKIE}=${generateCsrfToken()}`);

    expect(verifyCsrf(request, formDataWith(generateCsrfToken()))).toBe(false);
  });

  it("rejects a request with no cookie at all", async () => {
    const token = generateCsrfToken();
    const request = requestWith(null);

    expect(verifyCsrf(request, formDataWith(token))).toBe(false);
  });

  it("rejects a request with a cookie but no submitted token", async () => {
    const request = requestWith(`${CSRF_COOKIE}=${generateCsrfToken()}`);

    expect(verifyCsrf(request, formDataWith(""))).toBe(false);
  });

  it("finds the token among other cookies", async () => {
    const token = generateCsrfToken();
    const request = requestWith(`rinf_locale=zh-CN; ${CSRF_COOKIE}=${token}; rinf_session=abc`);

    expect(verifyCsrf(request, formDataWith(token))).toBe(true);
  });
});

describe("requireCsrf", () => {
  it("returns the parsed form when the token matches", async () => {
    const token = generateCsrfToken();
    const request = requestWith(`${CSRF_COOKIE}=${token}`, { csrf: token, title: "Hello" });

    const formData = await requireCsrf(request);

    expect(formData.get("title")).toBe("Hello");
  });

  it("throws a 403 response when the token is missing", async () => {
    const request = requestWith(null, { title: "Hello" });

    await expect(requireCsrf(request)).rejects.toSatisfy(
      (error: unknown) => error instanceof Response && error.status === 403
    );
  });
});

describe("generateCsrfToken", () => {
  it("is long, hex-only, and unique per call", () => {
    const first = generateCsrfToken();
    const second = generateCsrfToken();

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(first).not.toBe(second);
  });
});

describe("csrfCookie", () => {
  it("is HttpOnly and SameSite=Lax, and adds Secure over https", () => {
    const token = generateCsrfToken();

    expect(csrfCookie(token, false)).toContain("HttpOnly");
    expect(csrfCookie(token, false)).toContain("SameSite=Lax");
    expect(csrfCookie(token, false)).not.toContain("Secure");
    expect(csrfCookie(token, true)).toContain("Secure");
  });
});

function formDataWith(token: string): FormData {
  const formData = new FormData();
  if (token) formData.set("csrf", token);
  return formData;
}
