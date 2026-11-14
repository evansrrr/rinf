import { describe, expect, it } from "vitest";
import { constantTimeEqual, equalDigest, sha256 } from "./crypto";

describe("constantTimeEqual", () => {
  it("matches identical secrets", async () => {
    expect(await constantTimeEqual("correct horse", "correct horse")).toBe(true);
  });

  it("rejects different secrets, including prefix and trailing-difference cases", async () => {
    expect(await constantTimeEqual("correct horse", "correct horsE")).toBe(false);
    expect(await constantTimeEqual("correct horse", "correct")).toBe(false);
    expect(await constantTimeEqual("", "x")).toBe(false);
  });
});

describe("equalDigest", () => {
  it("compares hex digests produced by sha256", async () => {
    const a = await sha256("token");
    const b = await sha256("token");
    const c = await sha256("token2");

    expect(equalDigest(a, b)).toBe(true);
    expect(equalDigest(a, c)).toBe(false);
  });

  it("rejects mismatched lengths without indexing past the end", () => {
    expect(equalDigest("ab", "abc")).toBe(false);
  });
});
