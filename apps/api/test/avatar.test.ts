import { afterEach, describe, expect, it } from "vitest";
import worker from "../src/index";
import { API_ORIGIN, createSqliteD1, createTestEnv, jsonOf, registerUser, TestClient } from "./helpers";

class MemoryR2 {
  readonly objects = new Map<string, { bytes: Uint8Array; contentType: string }>();

  async put(key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }) {
    const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
    this.objects.set(key, { bytes, contentType: options?.httpMetadata?.contentType ?? "application/octet-stream" });
  }

  async get(key: string) {
    const stored = this.objects.get(key);
    if (!stored) return null;
    return {
      body: stored.bytes,
      httpMetadata: { contentType: stored.contentType },
    };
  }

  async delete(key: string) {
    this.objects.delete(key);
  }
}

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);

function upload(client: TestClient, bytes: Uint8Array, name: string, type: string): Promise<Response> {
  const form = new FormData();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  form.append("file", new File([copy.buffer], name, { type }));
  return client.request("POST", "/api/v1/me/avatar", { body: form });
}

describe("avatar uploads", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => db?.close());

  it("rejects uploads when the deployment has no avatar storage", async () => {
    db = createSqliteD1();
    const client = new TestClient(createTestEnv(db));
    await registerUser(client, "alice");
    const response = await upload(client, PNG_BYTES, "a.png", "image/png");
    expect(response.status).toBe(403);
    expect((await jsonOf(response)).error.code).toBe("avatar_disabled");
  });

  it("validates, stores, serves, and replaces avatars", async () => {
    db = createSqliteD1();
    const bucket = new MemoryR2();
    const env = createTestEnv(db, { AVATARS: bucket as unknown as R2Bucket });
    const client = new TestClient(env);
    const alice = await registerUser(client, "alice");

    const unsupported = await upload(client, new Uint8Array([1, 2, 3, 4, 5, 6]), "a.txt", "image/png");
    expect(unsupported.status).toBe(415);
    expect((await jsonOf(unsupported)).error.code).toBe("avatar_unsupported");

    const tooLarge = await upload(client, new Uint8Array(2 * 1024 * 1024 + 1), "big.png", "image/png");
    expect(tooLarge.status).toBe(413);
    expect((await jsonOf(tooLarge)).error.code).toBe("avatar_too_large");

    const uploaded = await upload(client, PNG_BYTES, "a.png", "image/png");
    expect(uploaded.status).toBe(200);
    const account = await jsonOf(uploaded);
    expect(account.user.avatarUrl).toMatch(
      new RegExp(`^${API_ORIGIN}/avatars/${alice.id}/\\d+-[0-9a-f-]+\\.png$`)
    );
    const firstKey = [...bucket.objects.keys()][0];
    expect(firstKey).toMatch(new RegExp(`^${alice.id}/\\d+-[0-9a-f-]+\\.png$`));

    const served = await worker.fetch(
      new Request(`${API_ORIGIN}/avatars/${firstKey}`),
      env,
      {} as ExecutionContext
    );
    expect(served.status).toBe(200);
    expect(served.headers.get("Content-Type")).toBe("image/png");
    expect(served.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(served.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");

    const head = await worker.fetch(
      new Request(`${API_ORIGIN}/avatars/${firstKey}`, { method: "HEAD" }),
      env,
      {} as ExecutionContext
    );
    expect(head.status).toBe(200);

    const second = await jsonOf(await upload(client, JPEG_BYTES, "a.jpg", "image/jpeg"));
    expect(second.user.avatarUrl).toMatch(/\.jpg$/);
    expect(bucket.objects.has(firstKey)).toBe(false);
    expect(bucket.objects.size).toBe(1);

    // Replacing with the same format must produce a fresh immutable URL.
    const secondKey = [...bucket.objects.keys()][0];
    const third = await jsonOf(await upload(client, JPEG_BYTES, "b.jpg", "image/jpeg"));
    const thirdKey = [...bucket.objects.keys()][0];
    expect(third.user.avatarUrl).not.toBe(second.user.avatarUrl);
    expect(thirdKey).not.toBe(secondKey);
    expect(bucket.objects.has(secondKey)).toBe(false);
    expect(bucket.objects.size).toBe(1);

    const missing = await worker.fetch(
      new Request(`${API_ORIGIN}/avatars/${alice.id}/missing.png`),
      env,
      {} as ExecutionContext
    );
    expect(missing.status).toBe(404);

    const malformed = await worker.fetch(
      new Request(`${API_ORIGIN}/avatars/%E0%A4%A`),
      env,
      {} as ExecutionContext
    );
    expect(malformed.status).toBe(404);

    const profile = await jsonOf(await client.request("GET", "/api/v1/users/alice"));
    expect(profile.user.avatarUrl).toBe(third.user.avatarUrl);

    const deleted = await client.request("DELETE", "/api/v1/me", {
      json: { confirm: "alice" },
    });
    expect(deleted.status).toBe(200);
    expect(bucket.objects.size).toBe(0);
  });
});
