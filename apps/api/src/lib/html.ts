import { markdownToPlainText, renderMarkdown } from "@rinf/plugin-markdown";

export const EXCERPT_MAX_CHARS = 240;

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Server-rendered `contentHtml`. When Markdown is enabled the sanitized
 * renderer from `@rinf/plugin-markdown` is used (raw HTML disabled, link
 * protocol allowlist); otherwise the raw text is HTML-escaped with line breaks
 * preserved as `<br>`.
 */
export function contentToHtml(content: string, markdownEnabled: boolean): string {
  if (markdownEnabled) return renderMarkdown(content);
  return escapeHtml(content).replace(/\r\n|\r|\n/g, "<br>");
}

/** Plain-text summary for cards/search results, truncated to 240 characters. */
export function toExcerpt(content: string): string {
  const plain = markdownToPlainText(content);
  if (plain.length <= EXCERPT_MAX_CHARS) return plain;
  return `${plain.slice(0, EXCERPT_MAX_CHARS - 1).trimEnd()}…`;
}
