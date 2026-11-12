import { describe, expect, it } from "vitest";
import { markdownToPlainText, renderMarkdown } from "./render";

describe("renderMarkdown", () => {
  it("renders headings, emphasis, lists, and links", () => {
    const html = renderMarkdown("# Title\n\n**bold** and *italic*\n\n- one\n- two");
    expect(html).toContain("<h1>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>one</li>");
  });

  it("escapes raw HTML to prevent script injection", () => {
    const html = renderMarkdown("<script>alert('xss')</script>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("blocks javascript: links", () => {
    const html = renderMarkdown("[click](javascript:alert(1))");
    expect(html).not.toContain("href=\"javascript:");
  });

  it("blocks data: URLs on images", () => {
    const html = renderMarkdown("![x](data:image/png;base64,AAAA)");
    expect(html).not.toContain("src=\"data:");
  });

  it("allows safe http(s) links", () => {
    const html = renderMarkdown("[site](https://example.com)");
    expect(html).toContain("href=\"https://example.com\"");
  });
});

describe("markdownToPlainText", () => {
  it("strips markup to plain text", () => {
    const text = markdownToPlainText("# Hello\n\nThis is **bold** [text](https://example.com).");
    expect(text).toBe("Hello This is bold text.");
  });
});
