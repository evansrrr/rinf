import { describe, expect, it } from "vitest";
import { githubProvider, googleProvider } from "./providers";
import { DEFAULT_OAUTH_SETTINGS } from "./settings";
import { getProviderConfig, listProviderStatuses, sanitizeUsername } from "./service";

describe("sanitizeUsername", () => {
  it("preserves letters, digits, underscores, and hyphens", () => {
    expect(sanitizeUsername("alice")).toBe("alice");
    expect(sanitizeUsername("alice_42")).toBe("alice_42");
    expect(sanitizeUsername("张三")).toBe("张三");
  });

  it("replaces separators and punctuation with underscores", () => {
    expect(sanitizeUsername("Alice Zhang")).toBe("Alice_Zhang");
    expect(sanitizeUsername("alice@example.com")).toBe("alice_example_com");
  });

  it("falls back to \"user\" when nothing usable remains", () => {
    expect(sanitizeUsername("!!!")).toBe("user");
    expect(sanitizeUsername("a")).toBe("user");
    expect(sanitizeUsername("")).toBe("user");
  });
});

describe("getProviderConfig", () => {
  it("returns null when a provider is unconfigured", () => {
    expect(getProviderConfig({}, "github")).toBeNull();
    expect(getProviderConfig({ OAUTH_GITHUB_CLIENT_ID: "id" }, "github")).toBeNull();
  });

  it("reads GitHub client credentials", () => {
    const config = getProviderConfig(
      { OAUTH_GITHUB_CLIENT_ID: "id", OAUTH_GITHUB_CLIENT_SECRET: "secret" },
      "github"
    );
    expect(config).toEqual({ clientId: "id", clientSecret: "secret" });
  });

  it("requires an issuer for OIDC", () => {
    expect(
      getProviderConfig(
        { OAUTH_OIDC_CLIENT_ID: "id", OAUTH_OIDC_CLIENT_SECRET: "secret" },
        "oidc"
      )
    ).toBeNull();
    const config = getProviderConfig(
      {
        OAUTH_OIDC_CLIENT_ID: "id",
        OAUTH_OIDC_CLIENT_SECRET: "secret",
        OAUTH_OIDC_ISSUER: "https://idp.example.com",
      },
      "oidc"
    );
    expect(config?.issuer).toBe("https://idp.example.com");
  });
});

describe("listProviderStatuses", () => {
  it("reports all providers disabled by default", () => {
    const statuses = listProviderStatuses({}, DEFAULT_OAUTH_SETTINGS);
    expect(statuses).toHaveLength(3);
    for (const status of statuses) {
      expect(status.enabled).toBe(false);
      expect(status.configured).toBe(false);
    }
  });
});

describe("provider authorize URLs", () => {
  it("builds the GitHub authorize URL with state and redirect", async () => {
    const url = await githubProvider.authorizeUrl(
      { clientId: "id", clientSecret: "secret" },
      "state123",
      "https://example.com/auth/oauth/github/callback"
    );
    expect(url).toContain("https://github.com/login/oauth/authorize");
    expect(url).toContain("client_id=id");
    expect(url).toContain("state=state123");
    expect(url).toContain("scope=read%3Auser+user%3Aemail");
  });

  it("builds the Google authorize URL with openid scope", async () => {
    const url = await googleProvider.authorizeUrl(
      { clientId: "id", clientSecret: "secret" },
      "state123",
      "https://example.com/auth/oauth/google/callback"
    );
    expect(url).toContain("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url).toContain("scope=openid+email+profile");
  });
});
