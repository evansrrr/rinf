import { describe, expect, it } from "vitest";
import { evaluateRateLimit } from "./rate-limit";

function counts(overrides: Partial<Parameters<typeof evaluateRateLimit>[0]> = {}) {
  return { emailMinute: 0, emailDay: 0, ipMinute: 0, ipHour: 0, ...overrides };
}

describe("evaluateRateLimit", () => {
  it("allows requests under every threshold", () => {
    expect(evaluateRateLimit(counts()).ok).toBe(true);
  });

  it("rejects when an email exceeds its per-minute limit", () => {
    const result = evaluateRateLimit(counts({ emailMinute: 1 }));
    expect(result.ok).toBe(false);
    expect(result.retryAfterSeconds).toBe(60);
  });

  it("rejects when an email exceeds its daily limit", () => {
    const result = evaluateRateLimit(counts({ emailDay: 5 }));
    expect(result.ok).toBe(false);
    expect(result.retryAfterSeconds).toBe(24 * 60 * 60);
  });

  it("rejects when an IP exceeds its per-minute limit", () => {
    const result = evaluateRateLimit(counts({ ipMinute: 5 }));
    expect(result.ok).toBe(false);
  });

  it("rejects when an IP exceeds its hourly limit", () => {
    const result = evaluateRateLimit(counts({ ipHour: 20 }));
    expect(result.ok).toBe(false);
    expect(result.retryAfterSeconds).toBe(60 * 60);
  });
});
