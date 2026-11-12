import MarkdownIt from "markdown-it";

/**
 * A single shared Markdown renderer configured for safety:
 * - `html: false` — raw HTML is escaped, never interpreted (blocks script/event
 *   injection through markup).
 * - `linkify: true` — bare URLs become links.
 * - `breaks: true` — a single newline renders as a line break, matching the
 *   plain-text editor's feel.
 * - a protocol allowlist on links that blocks `javascript:`, `data:`,
 *   `vbscript:` and other dangerous schemes.
 */
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
});

const SAFE_LINK = /^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/)/i;

md.validateLink = (url: string) => SAFE_LINK.test(url.trim());

/** Renders Markdown to sanitized HTML (safe to pass to `dangerouslySetInnerHTML`). */
export function renderMarkdown(text: string): string {
  if (!text) return "";
  return md.render(text);
}

/** Reduces Markdown to a plain-text excerpt for cards and summaries. */
export function markdownToPlainText(text: string): string {
  if (!text) return "";
  return stripHtml(md.render(text));
}

function stripHtml(html: string): string {
  return html
    // Block-level boundaries become spaces.
    .replace(/<\/(p|h[1-6]|li|ul|ol|blockquote|pre|table|tr|div)>/g, " ")
    .replace(/<br\s*\/?>/g, " ")
    // Remaining tags (inline markup) are removed entirely.
    .replace(/<[^>]*>/g, "")
    // Decode common entities.
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
