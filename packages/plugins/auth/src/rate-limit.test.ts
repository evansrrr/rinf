import { describe, expect, it } from "vitest";
import { DEFAULT_VERIFICATION_THRESHOLDS, evaluateRateLimit } from "./rate-limit";

function counts(overrides: Partial<Parameters<typeof evaluateRateLimit>[0]> = {}) {
  return { emailMinute: 0, emailDay: 0, ipMinute: 0, ipHour: 0, ...overrides };
}

describe("evaluateRateLimit", () => {
  it("allows requests under every threshold", () => {
    expect(evaluateRateLimit(counts(), DEFAULT_VERIFICATION_THRESHOLDS).ok).toBe(true);
  });

  it("rejects when an email exceeds its per-minute limit", () => {
    const result = evaluateRateLimit(counts({ emailMinute: 1 }), DEFAULT_VERIFICATION_THRESHOLDS);
    expect(result.ok).toBe(false);
    expect(result.retryAfterSeconds).toBe(60);
  });

  it("rejects when an email exceeds its daily limit", () => {
    const result = evaluateRateLimit(counts({ emailDay: 5 }), DEFAULT_VERIFICATION_THRESHOLDS);
    expect(result.ok).toBe(false);
    expect(result.retryAfterSeconds).toBe(24 * 60 * 60);
  });

  it("rejects when an IP exceeds its per-minute limit", () => {
    const result = evaluateRateLimit(counts({ ipMinute: 5 }), DEFAULT_VERIFICATION_THRESHOLDS);
    expect(result.ok).toBe(false);
  });

  it("rejects when an IP exceeds its hourly limit", () => {
    const result = evaluateRateLimit(counts({ ipHour: 20 }), DEFAULT_VERIFICATION_THRESHOLDS);
    expect(result.ok).toBe(false);
    expect(result.retryAfterSeconds).toBe(60 * 60);
  });

  it("respects custom thresholds", () => {
    const custom = { ...DEFAULT_VERIFICATION_THRESHOLDS, emailDayMax: 3 };
    expect(evaluateRateLimit(counts({ emailDay: 3 }), custom).ok).toBe(false);
    expect(evaluateRateLimit(counts({ emailDay: 2 }), custom).ok).toBe(true);
  });
});
