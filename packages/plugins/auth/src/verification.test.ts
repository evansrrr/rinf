import { describe, expect, it } from "vitest";
import { sha256 } from "./crypto";
import { createFakeDb } from "./testing/fake-d1";
import { MAX_CODE_ATTEMPTS, consumeVerificationCode } from "./verification";

const CODE = "123456";

async function setupStore() {
  const store = {
    row: { id: "code-1", code_hash: await sha256(CODE), attempts: 0 } as {
      id: string;
      code_hash: string;
      attempts: number;
    } | null,
  };

  const db = createFakeDb(({ query }) => {
    if (query.startsWith("SELECT id, code_hash, attempts")) return store.row ?? undefined;
    if (query.startsWith("UPDATE verification_codes SET attempts = attempts + 1")) {
      if (!store.row) return undefined;
      store.row.attempts += 1;
      return {};
    }
    if (query.startsWith("DELETE FROM verification_codes")) {
      store.row = null;
      return {};
    }
    return undefined;
  });

  return { db, store };
}

describe("consumeVerificationCode", () => {
  it("accepts the right code and burns it (one-time use)", async () => {
    const { db, store } = await setupStore();

    expect(await consumeVerificationCode(db, "a@b.co", CODE, "login")).toBe(true);
    expect(store.row).toBeNull();
  });

  it("rejects a wrong code and counts the attempt", async () => {
    const { db, store } = await setupStore();

    expect(await consumeVerificationCode(db, "a@b.co", "000000", "login")).toBe(false);
    expect(store.row?.attempts).toBe(1);
  });

  it("still accepts the right code while under the attempt cap", async () => {
    const { db, store } = await setupStore();

    for (let i = 0; i < MAX_CODE_ATTEMPTS - 1; i++) {
      expect(await consumeVerificationCode(db, "a@b.co", "000000", "login")).toBe(false);
    }
    expect(store.row?.attempts).toBe(MAX_CODE_ATTEMPTS - 1);

    expect(await consumeVerificationCode(db, "a@b.co", CODE, "login")).toBe(true);
  });

  it("burns the code once the attempt cap is reached, even with the right code", async () => {
    const { db, store } = await setupStore();

    for (let i = 0; i < MAX_CODE_ATTEMPTS; i++) {
      expect(await consumeVerificationCode(db, "a@b.co", "000000", "login")).toBe(false);
    }
    expect(store.row?.attempts).toBe(MAX_CODE_ATTEMPTS);

    // The over-cap lookup deletes the row before any comparison happens.
    expect(await consumeVerificationCode(db, "a@b.co", CODE, "login")).toBe(false);
    expect(store.row).toBeNull();
  });

  it("returns false when no live code exists", async () => {
    const { db } = await setupStore();
    await consumeVerificationCode(db, "a@b.co", CODE, "login");

    expect(await consumeVerificationCode(db, "a@b.co", CODE, "login")).toBe(false);
  });
});
