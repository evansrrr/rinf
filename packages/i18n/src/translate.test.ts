import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, resolveLocale } from "./locale";
import { createTranslator, format } from "./translate";

describe("resolveLocale", () => {
  it("prefers a valid cookie over Accept-Language", () => {
    expect(resolveLocale("zh-CN", "en-US,en;q=0.9")).toBe("zh-CN");
    expect(resolveLocale("en", "zh-CN,zh;q=0.9")).toBe("en");
  });

  it("ignores an unknown cookie value and falls back to the header", () => {
    expect(resolveLocale("fr", "zh-CN,zh;q=0.9")).toBe("zh-CN");
  });

  it("maps regional tags onto a supported locale", () => {
    expect(resolveLocale(null, "zh-Hans-CN,zh;q=0.9")).toBe("zh-CN");
    expect(resolveLocale(null, "en-GB,en;q=0.8")).toBe("en");
  });

  it("skips unsupported languages and keeps scanning", () => {
    expect(resolveLocale(null, "de-DE,zh-CN;q=0.8")).toBe("zh-CN");
  });

  it("falls back to the default when nothing matches", () => {
    expect(resolveLocale(null, "de-DE,fr;q=0.8")).toBe(DEFAULT_LOCALE);
    expect(resolveLocale(null, "")).toBe(DEFAULT_LOCALE);
    expect(resolveLocale(null, null)).toBe(DEFAULT_LOCALE);
  });
});

describe("format", () => {
  it("fills placeholders", () => {
    expect(format("Page {page}", { page: 3 })).toBe("Page 3");
    expect(format("{count} unread", { count: 0 })).toBe("0 unread");
  });

  it("leaves unknown placeholders alone instead of printing undefined", () => {
    expect(format("Hi {name}", {})).toBe("Hi {name}");
  });

  it("returns the template unchanged without vars", () => {
    expect(format("plain")).toBe("plain");
  });
});

describe("createTranslator", () => {
  it("translates known keys per locale", () => {
    expect(createTranslator("en")("common.home")).toBe("Home");
    expect(createTranslator("zh-CN")("common.home")).toBe("首页");
  });

  it("interpolates through the translator", () => {
    expect(createTranslator("zh-CN")("post.minRead", { minutes: 5 })).toBe("阅读约 5 分钟");
  });
});
