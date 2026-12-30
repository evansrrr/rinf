import { afterEach, describe, expect, it } from "vitest";
import { createSqliteD1, createTestEnv, jsonOf, TestClient } from "./helpers";

describe("API smoke", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => db?.close());

  it("serves site metadata and the OpenAPI document", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    const site = await client.request("GET", "/api/v1/site");
    expect(site.status).toBe(200);
    const siteBody = await jsonOf(site);
    expect(siteBody.site.apiVersion).toBe("v1");
    expect(siteBody.capabilities.comments.allowAnonymous).toBe(false);

    const doc = await client.request("GET", "/api/v1/openapi.json");
    expect(doc.status).toBe(200);
    const document = await jsonOf(doc);
    expect(document.openapi).toBe("3.1.0");
    expect(document.paths["/api/v1/site"]).toBeTruthy();
    expect(document.paths["/api/v1/posts"]).toBeTruthy();
  });
});
