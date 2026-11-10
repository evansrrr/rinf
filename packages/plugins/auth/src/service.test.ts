import { describe, expect, it } from "vitest";
import { validateUsername } from "./service";

describe("validateUsername", () => {
  it("accepts a normal username", () => {
    expect(validateUsername("alice")).toBeNull();
    expect(validateUsername("alice_42")).toBeNull();
    expect(validateUsername("张三")).toBeNull();
  });

  it("rejects empty, too-short, and too-long usernames", () => {
    expect(validateUsername("")).not.toBeNull();
    expect(validateUsername("a")).not.toBeNull();
    expect(validateUsername("x".repeat(33))).not.toBeNull();
  });

  it("rejects whitespace and disallowed characters", () => {
    expect(validateUsername("al ice")).not.toBeNull();
    expect(validateUsername("alice@x")).not.toBeNull();
  });
});
